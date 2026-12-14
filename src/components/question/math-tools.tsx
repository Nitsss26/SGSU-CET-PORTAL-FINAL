"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, Sigma } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MathText } from "./math-text";

/* MathLive registers the <math-field> custom element; it is loaded only when the dialog opens. */
type MathfieldEl = HTMLElement & { value: string; executeCommand?: (c: string) => void; focus(): void };
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "math-field": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { "math-virtual-keyboard-policy"?: string };
    }
  }
}

let mathliveReady: Promise<void> | null = null;
function loadMathLive() {
  mathliveReady ??= import("mathlive").then((m) => {
    // Fonts and sounds are served by this application (copied at install time), not a CDN.
    m.MathfieldElement.fontsDirectory = "/vendor/mathlive/fonts";
    m.MathfieldElement.soundsDirectory = null;
    // Extra tabs for calculus and functions next to MathLive's own number, symbol, letter and Greek keyboards.
    const k = (latex: string, label?: string) => (label ? { latex, label } : { latex });
    const calculus = {
      label: "∫ Calculus",
      tooltip: "Integrals, derivatives, limits, sums",
      rows: [
        [k("\\int"), k("\\int_{#?}^{#?}"), k("\\iint"), k("\\iiint"), k("\\oint"), k("\\,dx", "dx"), k("\\,dy", "dy"), k("\\,dt", "dt")],
        [k("\\frac{d}{dx}"), k("\\frac{d^2}{dx^2}"), k("\\frac{dy}{dx}"), k("\\frac{\\partial}{\\partial x}"), k("\\partial"), k("\\nabla"), k("f'(x)"), k("f''(x)")],
        [k("\\lim_{x\\to #?}"), k("\\lim_{x\\to\\infty}"), k("\\sum_{i=1}^{n}"), k("\\sum_{#?}^{#?}"), k("\\prod_{#?}^{#?}"), k("\\infty"), k("\\to"), k("\\Delta")],
        [k("\\vec{#?}"), k("\\hat{#?}"), k("\\overline{#?}"), k("\\dot{#?}"), k("\\ddot{#?}"), k("|#?|"), k("\\left\\lVert #?\\right\\rVert"), "[backspace]"],
      ],
    };
    const functions = {
      label: "f(x) Functions",
      tooltip: "Functions, trigonometry, logarithms, matrices",
      rows: [
        [k("f(x)"), k("g(x)"), k("f(#?)"), k("f^{-1}(x)"), k("(f\\circ g)(x)"), k("e^{#?}"), k("\\log_{#?}"), k("\\ln")],
        [k("\\sin"), k("\\cos"), k("\\tan"), k("\\cot"), k("\\sec"), k("\\csc"), k("\\sin^{-1}"), k("\\cos^{-1}")],
        [k("\\tan^{-1}"), k("\\sinh"), k("\\cosh"), k("\\sqrt{#?}"), k("\\sqrt[#?]{#?}"), k("\\binom{#?}{#?}"), k("{}^{#?}C_{#?}", "ⁿCᵣ"), k("#?!", "n!")],
        [k("\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}", "2×2"), k("\\begin{vmatrix}#?&#?\\\\#?&#?\\end{vmatrix}", "det"), k("\\lfloor #?\\rfloor"), k("\\lceil #?\\rceil"), k("\\le"), k("\\ge"), k("\\ne"), "[backspace]"],
      ],
    };
    const sets = {
      label: "∈ Sets & Logic",
      tooltip: "Sets, logic, number systems, relations, geometry",
      rows: [
        [k("\\in"), k("\\notin"), k("\\subset"), k("\\subseteq"), k("\\supset"), k("\\cup"), k("\\cap"), k("\\emptyset"), k("A'"), k("\\setminus")],
        [k("\\forall"), k("\\exists"), k("\\neg"), k("\\land"), k("\\lor"), k("\\Rightarrow"), k("\\Leftrightarrow"), k("\\therefore"), k("\\because"), k("\\mid")],
        [k("\\mathbb{N}"), k("\\mathbb{Z}"), k("\\mathbb{Q}"), k("\\mathbb{R}"), k("\\mathbb{C}"), k("\\equiv"), k("\\approx"), k("\\propto"), k("\\sim"), k("\\cong")],
        [k("\\angle"), k("\\triangle"), k("\\perp"), k("\\parallel"), k("^{\\circ}", "°"), k("\\overrightarrow{#?}"), k("\\overline{#?}"), k("\\pm"), k("\\mp"), "[backspace]"],
      ],
    };
    const physics = {
      label: "⚛ Physics",
      tooltip: "Physics symbols, constants and units",
      rows: [
        [k("\\vec{F}"), k("\\vec{v}"), k("\\vec{a}"), k("\\hat{i}"), k("\\hat{j}"), k("\\hat{k}"), k("\\cdot"), k("\\times"), k("\\Delta"), k("\\hbar")],
        [k("\\varepsilon_0"), k("\\mu_0"), k("\\lambda"), k("\\omega"), k("\\theta"), k("\\phi"), k("\\Omega"), k("\\rho"), k("\\tau"), k("\\nu")],
        [k("\\,\\text{m}", "m"), k("\\,\\text{kg}", "kg"), k("\\,\\text{s}", "s"), k("\\,\\text{N}", "N"), k("\\,\\text{J}", "J"), k("\\,\\text{W}", "W"), k("\\,\\text{V}", "V"), k("\\,\\text{A}", "A"), k("\\,\\Omega", "Ω"), k("\\,\\text{Hz}", "Hz")],
        [k("\\,\\text{m/s}", "m/s"), k("\\,\\text{m/s}^2", "m/s²"), k("\\,\\text{eV}", "eV"), k("\\,\\text{K}", "K"), k("^{\\circ}\\text{C}", "°C"), k("\\,\\text{mol}", "mol"), k("\\times 10^{#?}", "×10ⁿ"), k("\\,\\mathring{A}", "Å"), k("\\,\\text{T}", "T"), "[backspace]"],
      ],
    };
    const chemistry = {
      label: "⚗ Chemistry",
      tooltip: "Reaction arrows, charges, states and common groups",
      rows: [
        [k("\\rightarrow"), k("\\leftarrow"), k("\\rightleftharpoons"), k("\\xrightarrow{#?}"), k("\\xrightarrow{\\Delta}", "→Δ"), k("\\uparrow"), k("\\downarrow"), k("\\longrightarrow"), k("+"), k("\\cdot")],
        [k("_{#?}", "xₙ"), k("^{#?}", "xⁿ"), k("^{+}", "⁺"), k("^{-}", "⁻"), k("^{2+}", "²⁺"), k("^{2-}", "²⁻"), k("^{3+}", "³⁺"), k("{}^{#?}_{#?}\\text{X}", "ᴬ_ZX"), k("e^{-}", "e⁻"), k("\\delta^{+}", "δ⁺")],
        [k("\\text{(s)}", "(s)"), k("\\text{(l)}", "(l)"), k("\\text{(g)}", "(g)"), k("\\text{(aq)}", "(aq)"), k("\\text{H}_2\\text{O}", "H₂O"), k("\\text{CO}_2", "CO₂"), k("\\text{NH}_3", "NH₃"), k("\\text{CH}_3", "CH₃"), k("\\text{OH}^{-}", "OH⁻"), k("\\text{H}^{+}", "H⁺")],
        [k("\\Delta H"), k("\\Delta G"), k("\\Delta S"), k("K_{c}"), k("K_{p}"), k("K_{a}"), k("\\text{pH}", "pH"), k("[#?]", "[ ]"), k("\\,\\text{M}", "M"), "[backspace]"],
      ],
    };
    window.mathVirtualKeyboard.layouts = ["numeric", "symbols", calculus, functions, sets, physics, chemistry, "alphabetic", "greek"];
  });
  return mathliveReady;
}

/**
 * Formula editor with MathLive's on-screen math keyboard. The result is inserted into the
 * question as `$…$` LaTeX, which the live preview renders with KaTeX.
 */
export function MathKeyboardDialog({ open, onOpenChange, onInsert }: { open: boolean; onOpenChange: (o: boolean) => void; onInsert: (latex: string) => void }) {
  const ref = useRef<MathfieldEl | null>(null);
  const [ready, setReady] = useState(false);
  const [latex, setLatex] = useState("");
  const [display, setDisplay] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    loadMathLive()
      .then(() => live && setReady(true))
      .catch(() => toast.error("The math keyboard could not be loaded."));
    return () => {
      live = false;
    };
  }, [open]);

  // The <math-field> is created again every time the dialog opens, so the listener follows the element
  // itself (not just "MathLive loaded"). Otherwise a second opening never updates the formula and
  // Insert stays disabled.
  const [fieldEl, setFieldEl] = useState<MathfieldEl | null>(null);
  useEffect(() => {
    const el = fieldEl;
    if (!ready || !el) return;
    const onInput = () => setLatex(el.value);
    el.addEventListener("input", onInput);
    el.addEventListener("change", onInput);
    queueMicrotask(() => setLatex(el.value ?? ""));
    const t = setTimeout(() => {
      el.focus();
      requestAnimationFrame(() => el.focus());
      (window as unknown as { mathVirtualKeyboard?: { show: () => void } }).mathVirtualKeyboard?.show();
    }, 120);
    return () => {
      el.removeEventListener("input", onInput);
      el.removeEventListener("change", onInput);
      clearTimeout(t);
    };
  }, [ready, fieldEl]);

  // Keep the dialog above MathLive's on-screen keyboard so Insert/Cancel are never covered.
  const [kbHeight, setKbHeight] = useState(0);
  useEffect(() => {
    if (!ready) return;
    const kb = (window as unknown as { mathVirtualKeyboard?: EventTarget & { boundingRect?: DOMRect; visible?: boolean } }).mathVirtualKeyboard;
    if (!kb) return;
    const onGeometry = () => setKbHeight(kb.visible ? Math.round(kb.boundingRect?.height ?? 0) : 0);
    kb.addEventListener("geometrychange", onGeometry);
    kb.addEventListener("virtual-keyboard-toggle", onGeometry);
    onGeometry();
    return () => {
      kb.removeEventListener("geometrychange", onGeometry);
      kb.removeEventListener("virtual-keyboard-toggle", onGeometry);
    };
  }, [ready]);

  const close = (o: boolean) => {
    if (!o) {
      (window as unknown as { mathVirtualKeyboard?: { hide: () => void } }).mathVirtualKeyboard?.hide();
      setLatex("");
      if (ref.current) ref.current.value = "";
    }
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        size="lg"
        // MathLive's on-screen keyboard lives outside the dialog; pressing its keys must not close the dialog.
        // It closes only with Cancel, Insert, the close button or Escape.
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onFocusOutside={(e) => e.preventDefault()}
        // Focus goes to the formula field (not the close button), also when the dialog is opened again.
        onOpenAutoFocus={(e) => e.preventDefault()}
        style={kbHeight && open ? { top: `calc((100vh - ${kbHeight}px) / 2)`, maxHeight: `calc(100vh - ${kbHeight}px - 1rem)` } : undefined}
      >
        <DialogHeader>
          <DialogTitle>Insert a formula</DialogTitle>
          <DialogDescription>Type or use the math keyboard (fractions, powers, roots, Greek letters, integrals, matrices…).</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {!ready ? (
            <p className="text-sm text-muted-foreground">Loading the math keyboard…</p>
          ) : (
            <math-field ref={(node: HTMLElement | null) => { ref.current = node as MathfieldEl | null; setFieldEl(node as MathfieldEl | null); }} math-virtual-keyboard-policy="manual" data-testid="math-field" className="block w-full rounded-md border px-3 py-2 text-xl" />
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={display} onChange={(e) => setDisplay(e.target.checked)} /> Display formula on its own line ($$…$$)
          </label>
          {latex && (
            <div className="rounded-md border bg-muted/30 p-3">
              <p className="mb-1 text-xs text-muted-foreground">Preview</p>
              <MathText text={display ? `$$${latex}$$` : `$${latex}$`} />
              <p className="mt-2 break-all font-mono text-xs text-muted-foreground">{latex}</p>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
          <Button
            disabled={!(latex || fieldEl?.value || "").trim()}
            data-testid="math-insert"
            onClick={() => {
              const v = (fieldEl?.value ?? latex).trim() || latex.trim();
              if (!v) return;
              onInsert(display ? `$$${v}$$` : `$${v}$`);
              close(false);
            }}
          >
            <Sigma /> Insert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MathToolbar({ onKeyboard }: { onKeyboard: () => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button type="button" size="xs" variant="outline" onClick={onKeyboard} data-testid="open-math-keyboard"><Keyboard /> Math keyboard</Button>
    </div>
  );
}
