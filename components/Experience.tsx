"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, type ReactNode } from "react";
import { bridge } from "@/lib/stage/bridge";
import type { Mode } from "@/lib/stage/stage";
import { buildStory } from "@/lib/stage/story";

/** Owns the frame loop: Lenis scrolls, ScrollTrigger reads it, then the 3D stage draws. */
export function Experience({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null), backdrop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = document.documentElement;
    const lenis = new Lenis({ autoRaf: false, lerp: 0.09, anchors: true });
    const scroll = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(scroll);
    gsap.ticker.lagSmoothing(0);

    const context = gsap.context(() => {
      buildStory(document.getElementById("story")!, backdrop.current!);
      // The scene follows the scroll position itself, so a jump across several sections lands on the right one.
      const starts = (id: string) => ScrollTrigger.create({ trigger: "#" + id, start: "top 62%", end: "max", onToggle: () => sync(), onRefresh: () => sync() });
      const sync = () => {
        const mode: Mode = network?.isActive ? "city" : withdraw?.isActive ? "atm" : "story";
        if (root.dataset.mode === mode) return;
        root.dataset.mode = mode;
        bridge.stage?.go(mode);
      };
      let network: ScrollTrigger | undefined, withdraw: ScrollTrigger | undefined;
      withdraw = starts("withdraw");
      network = starts("network");
      ScrollTrigger.create({
        trigger: "#proof", start: "top top",
        onToggle: ({ isActive }) => { if (bridge.stage) bridge.stage.paused = isActive; },
        end: "max",
      });
    });

    // The consoles grow when their data arrives, which moves everything below them.
    let height = 0;
    const main = document.querySelector("main")!;
    const resized = new ResizeObserver(() => {
      if (main.offsetHeight === height) return;
      height = main.offsetHeight;
      ScrollTrigger.refresh();
    });
    resized.observe(main);

    let closed = false;
    const boot = async () => {
      await document.fonts.load('800 100px "Anek Latin Variable"', "₹500 Smart ATM");
      const { Stage } = await import("@/lib/stage/stage");
      if (closed || !canvas.current) return;
      const stage = new Stage(canvas.current);
      bridge.stage = stage;
      stage.go((root.dataset.mode as Mode | undefined) ?? "story");
      gsap.ticker.add(stage.render);
      root.classList.add("stage-ready");
      await stage.warm();
    };
    boot().catch((error) => {
      console.warn("3D is not available, showing the page without it.", error);
      root.classList.add("stage-off");
    });
    void document.fonts.ready.then(() => ScrollTrigger.refresh());

    return () => {
      closed = true;
      resized.disconnect();
      if (bridge.stage) { gsap.ticker.remove(bridge.stage.render); bridge.stage.dispose(); bridge.stage = null; }
      gsap.ticker.remove(scroll);
      context.revert();
      lenis.destroy();
    };
  }, []);

  return (
    <>
      <div className="backdrop" ref={backdrop} aria-hidden="true" />
      <div className="backdrop backdrop-live" aria-hidden="true" />
      <canvas className="stage" ref={canvas} aria-hidden="true" />
      {children}
    </>
  );
}
