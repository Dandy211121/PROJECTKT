"""Spatial windows and bounded batched scoring for the original ensemble."""
from itertools import chain, islice
from time import perf_counter

import numpy as np
import torch


def window_geometry(width, height, crop_size, stride, scale_multiplier=1.35):
    limit = min(width, height)
    scales = tuple(dict.fromkeys(size for size in (crop_size, int(crop_size * scale_multiplier))
                                 if size <= limit)) or (limit,)

    def positions(length, size, step):
        end = length - size
        return chain(range(0, end, step), (end,))

    for size in scales:
        step = min(stride, max(1, size // 2))
        for y in positions(height, size, step):
            for x in positions(width, size, step):
                yield x, y, size


def evaluate_windows(image, windows, transform, forward, centroids, thresholds, batch_size, diagnostics):
    """Move one score matrix per batch to CPU and keep at most one batch of tensors."""
    min_logit, min_confidence, min_res, min_eff = thresholds
    funnel = dict.fromkeys(("generated_windows", "background_rejected", "valid_crops",
                            "model_inference", "model_batches", "logit_passed", "agreement_passed",
                            "confidence_passed", "similarity_passed"), 0)
    records, accepted = [], []
    elapsed = dict.fromkeys(("grayscale", "background", "preprocessing", "model_scoring", "filtering"), 0.0)
    started = perf_counter()
    gray = np.asarray(image.convert("L"))
    elapsed["grayscale"] += perf_counter() - started

    def crops():
        for x, y, size in windows:
            funnel["generated_windows"] += 1
            window_id = funnel["generated_windows"]
            bounds = (x, y, x + size, y + size)
            started = perf_counter()
            foreground = gray[y:y + size, x:x + size].std() >= 16.0
            elapsed["background"] += perf_counter() - started
            if diagnostics:
                records.append({"window_id": window_id, "coordinates": bounds, "crop_size": size,
                                "rejection_stage": "NOT_EVALUATED" if foreground else "BACKGROUND"})
            if not foreground:
                funnel["background_rejected"] += 1
                continue
            funnel["valid_crops"] += 1
            started = perf_counter()
            tensor = transform(image.crop(bounds))
            elapsed["preprocessing"] += perf_counter() - started
            yield (x, y, size, window_id), tensor

    pending = crops()
    while batch := list(islice(pending, batch_size)):
        started = perf_counter()
        funnel["model_inference"] += len(batch)
        funnel["model_batches"] += 1
        with torch.inference_mode():
            logits_res, feat_res, logits_eff, feat_eff = forward(torch.stack([tensor for _, tensor in batch]))
            prob_res, prob_eff = logits_res.softmax(1), logits_eff.softmax(1)
            probs = (prob_res + prob_eff) / 2
            confidence, prediction = probs.max(1)
            logit_res, logit_eff = logits_res.amax(1), logits_eff.amax(1)
            agreement = prob_res.argmax(1) == prob_eff.argmax(1)
            sim_res = (feat_res @ centroids[0].T).amax(1)
            sim_eff = (feat_eff @ centroids[1].T).amax(1)
            finite = torch.isfinite(torch.cat((logits_res, logits_eff, sim_res[:, None], sim_eff[:, None]), 1)).all(1)
            logit_ok = finite & (logit_res >= min_logit) & (logit_eff >= min_logit)
            agreement_ok = logit_ok & agreement
            confidence_ok = agreement_ok & (confidence >= min_confidence)
            similarity_ok = confidence_ok & (sim_res >= min_res) & (sim_eff >= min_eff)
            rows = torch.column_stack((logit_ok, agreement_ok, confidence_ok, similarity_ok,
                                       confidence, prediction, probs, logit_res, logit_eff,
                                       sim_res, sim_eff, prob_res, prob_eff)).cpu().tolist()
        elapsed["model_scoring"] += perf_counter() - started
        started = perf_counter()
        for ((x, y, size, number), _), row in zip(batch, rows):
            for key, value in zip(("logit_passed", "agreement_passed", "confidence_passed", "similarity_passed"), row[:4]):
                funnel[key] += int(value)
            if diagnostics:
                record = records[number - 1]
                stages = ("MIN_LOGIT", "CLASS_AGREEMENT", "CONFIDENCE", "SIMILARITY")
                record.update(confidence=round(row[4] * 100, 4), predicted_index=int(row[5]),
                              ensemble_probabilities=row[6:9], max_logit_res=row[9], max_logit_eff=row[10],
                              similarity_res=row[11], similarity_eff=row[12],
                              resnet18_probabilities=row[13:16], efficientnet_b0_probabilities=row[16:19],
                              rejection_stage=next((stage for stage, passes in zip(stages, row) if not passes),
                                                   "PRE_NMS"))
            if row[3]:
                accepted.append((x, y, size, number, int(row[5]), row[4], row[6:9]))
        elapsed["filtering"] += perf_counter() - started
    return accepted, funnel, records, {key: value * 1000 for key, value in elapsed.items()}
