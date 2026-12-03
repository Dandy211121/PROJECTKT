"""Read current numeric arrays and the two pinned NumPy legacy assets."""
import hashlib
import io
import pickle

import numpy as np


LEGACY_HASHES = {
    512: "1608ec9b439823c523003afe6bd60a1e646dc7eb88f71f00b8f09cfa0fded414",
    1280: "6e89baae5e24d42d0c39cfc68dd622c2519cf30d5b444d089968181902a8be3e",
}


class CentroidUnpickler(pickle.Unpickler):
    def find_class(self, module, name):
        if module == "numpy" and name in {"dtype", "ndarray"}:
            return getattr(np, name)
        if module in {"numpy.core.multiarray", "numpy._core.multiarray"} and name == "_reconstruct":
            return np._core.multiarray._reconstruct
        raise pickle.UnpicklingError("Tipe objek centroid tidak didukung.")


def read_centroids(path, classes, dimension):
    with open(path, "rb") as stream:
        data = stream.read(256 * 1024 + 1)
    if len(data) > 256 * 1024:
        raise ValueError("Berkas centroid melampaui ukuran yang didukung.")
    stream = io.BytesIO(data)
    try:
        array = np.load(stream, allow_pickle=False)
    except ValueError:
        if hashlib.sha256(data).hexdigest() != LEGACY_HASHES.get(dimension):
            raise ValueError("Hash centroid legacy tidak dikenal.") from None
        stream.seek(0)
        if np.lib.format.read_magic(stream) != (1, 0):
            raise ValueError("Versi centroid legacy tidak didukung.")
        np.lib.format.read_array_header_1_0(stream)
        values = CentroidUnpickler(stream).load().item()
        if set(values) != set(classes):
            raise ValueError("Pemetaan kelas centroid tidak sesuai.")
        array = np.stack([values[name] for name in classes])
    if not isinstance(array, np.ndarray) or array.dtype.kind != "f":
        raise ValueError("Centroid harus berupa array numerik float.")
    array = np.asarray(array, dtype=np.float32)
    if array.shape != (len(classes), dimension) or not np.isfinite(array).all():
        raise ValueError("Bentuk atau nilai centroid tidak sesuai.")
    if np.any(np.linalg.norm(array, axis=1) == 0):
        raise ValueError("Centroid tidak boleh berupa vektor nol.")
    return array
