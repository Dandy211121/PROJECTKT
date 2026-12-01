import React from "react";
import { C } from "../../data/index.js";
import { Badge } from "../ui/index.js";
import { Spark } from "../charts/index.js";

export function SensorsList({ list }) {
  return (
    <div>
      {list.map(([n, v, u, st, p]) => (
        <div className="sen" key={n}>
          <div className="n">
            <b>{n}</b>
            <small>
              {v === null ? "Data sensor belum tersedia" : "Diperbarui 08:00 WIB"}
            </small>
          </div>
          {v !== null && <Spark p={p} c={st === "Normal" ? C.ok : C.raw} />}
          <b className="val">
            {v === null ? "—" : v}
            <small>{v !== null && ` ${u}`}</small>
          </b>
          {v === null ? (
            <Badge c="off">Sensor offline</Badge>
          ) : (
            <Badge c={st === "Normal" ? "ok" : "raw"}>{st}</Badge>
          )}
        </div>
      ))}
    </div>
  );
}
