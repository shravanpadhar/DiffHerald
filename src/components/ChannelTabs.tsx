"use client";
import { useRef } from "react";
import type { Channel } from "@/lib/types";
import { channelName } from "./labels";

export function ChannelTabs({ channels, value, onChange }: { channels: Channel[]; value: Channel; onChange: (c: Channel) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = channels[(channels.indexOf(value) + step + channels.length) % channels.length];
    onChange(next);
    const tab = box.current?.querySelector<HTMLButtonElement>(`#tab-${next}`);
    tab?.focus(); tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  return (
    <div ref={box} role="tablist" aria-label="Channel" onKeyDown={move} className="flex overflow-x-auto border-b border-line">
      {channels.map((c) => (
        <button key={c} id={`tab-${c}`} role="tab" type="button" aria-selected={c === value} aria-controls="channel-panel" tabIndex={c === value ? 0 : -1} onClick={() => onChange(c)}
          className={`min-h-11 shrink-0 border-b-2 px-4 ${c === value ? "border-accent font-medium" : "border-transparent text-muted"}`}>{channelName[c]}</button>
      ))}
    </div>
  );
}
