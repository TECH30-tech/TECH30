"use client";

import { useState } from "react";

export default function CopyLink() {
  const [label, setLabel] = useState("COPY LINK");

  function copy() {
    if (typeof window === "undefined") return;
    const done = () => {
      setLabel("COPIED");
      setTimeout(() => setLabel("COPY LINK"), 1600);
    };
    navigator.clipboard.writeText(window.location.href).then(done).catch(done);
  }

  return (
    <button className="t30-btn t30-primary" onClick={copy}>
      <span>{label}</span>
    </button>
  );
}
