"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { getCurrentMember, logout } from "../lib/auth";
import { LoginModal } from "./LoginModal";
import { EnrollModal } from "./EnrollModal";

interface Props {
  onRegisterClick?: () => void;
}

// Cursor-reactive electromagnetic field — WebGL shaders
const VERT_SRC = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG_SRC = `
precision mediump float;
uniform float u_time;
uniform vec2 u_mouse;
uniform vec2 u_res;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.1 + vec2(1.3, 0.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 mp = u_mouse / u_res;
  float dist = length(uv - mp);
  float prox = smoothstep(0.72, 0.0, dist);
  float n = fbm(uv * 7.0 + u_time * 0.09);
  float glow = prox * n;
  vec3 col = vec3(0.85, 0.48, 0.18) * glow * 0.32;
  gl_FragColor = vec4(col, glow * 0.17);
}
`;

function buildGL(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };

  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    gl,
    uTime: gl.getUniformLocation(prog, "u_time"),
    uMouse: gl.getUniformLocation(prog, "u_mouse"),
    uRes: gl.getUniformLocation(prog, "u_res"),
  };
}

export function Navbar({ onRegisterClick }: Props) {
  const pathname = usePathname();
  const [initials, setInitials] = useState("··");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const turbRef = useRef<SVGFETurbulenceElement>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement>(null);

  const mouseRef = useRef({ x: -1, y: 0.5 }); // start off-canvas → no glow
  const rafGLRef = useRef<number>(0);
  const noiseAnimRef = useRef<number>(0);
  const noiseStateRef = useRef({ scale: 0, phase: 0, active: false });
  const activeTabRef = useRef<HTMLElement | null>(null);

  function readAuth() {
    const m = getCurrentMember();
    if (m?.name) {
      setInitials(
        m.name
          .trim()
          .split(/\s+/)
          .map((w: string) => w[0])
          .slice(0, 2)
          .join("")
          .toUpperCase()
      );
      setIsLoggedIn(true);
    } else {
      setInitials("··");
      setIsLoggedIn(false);
    }
  }

  useEffect(() => { readAuth(); }, []);
  useEffect(() => { setMounted(true); }, []);

  // WebGL cursor-reactive field
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = buildGL(canvas);
    if (!ctx) return;
    const { gl, uTime, uMouse, uRes } = ctx;

    function resize() {
      const w = canvas!.clientWidth;
      const h = canvas!.clientHeight;
      canvas!.width = w;
      canvas!.height = h;
      gl.viewport(0, 0, w, h);
    }
    resize();
    window.addEventListener("resize", resize);

    const t0 = performance.now();

    function draw() {
      const t = (performance.now() - t0) / 1000;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uMouse, mouseRef.current.x * canvas!.width, mouseRef.current.y * canvas!.height);
      gl.uniform2f(uRes, canvas!.width, canvas!.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      rafGLRef.current = requestAnimationFrame(draw);
    }

    rafGLRef.current = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(rafGLRef.current);
    };
  }, []);

  const handleNavMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    mouseRef.current = {
      x: (e.clientX - rect.left) / rect.width,
      y: 1.0 - (e.clientY - rect.top) / rect.height, // flip Y for WebGL space
    };
  }, []);

  const handleNavMouseLeave = useCallback(() => {
    mouseRef.current = { x: -1, y: 0.5 }; // park off-canvas → no glow
  }, []);

  // SVG turbulence noise burst for locked tabs
  const startNoiseBurst = useCallback((el: HTMLElement) => {
    if (activeTabRef.current && activeTabRef.current !== el) {
      activeTabRef.current.classList.remove("sz-noising");
    }
    activeTabRef.current = el;
    el.classList.add("sz-noising");

    const state = noiseStateRef.current;
    state.active = true;
    state.scale = 0;
    state.phase = 0;
    cancelAnimationFrame(noiseAnimRef.current);

    const step = () => {
      if (!state.active) return;
      state.phase += 0.055;
      state.scale =
        state.scale < 13
          ? Math.min(13, state.scale + 2.8)
          : 7 + Math.sin(state.phase * 3.1) * 3;
      const freq = 0.55 + Math.sin(state.phase * 1.7) * 0.18;
      turbRef.current?.setAttribute("baseFrequency", `${freq.toFixed(3)} ${(freq * 0.85).toFixed(3)}`);
      dispRef.current?.setAttribute("scale", state.scale.toFixed(1));
      noiseAnimRef.current = requestAnimationFrame(step);
    };
    noiseAnimRef.current = requestAnimationFrame(step);
  }, []);

  const stopNoiseBurst = useCallback((el: HTMLElement) => {
    const state = noiseStateRef.current;
    state.active = false;
    cancelAnimationFrame(noiseAnimRef.current);

    const decay = () => {
      state.scale *= 0.74;
      if (state.scale > 0.4) {
        dispRef.current?.setAttribute("scale", state.scale.toFixed(1));
        noiseAnimRef.current = requestAnimationFrame(decay);
      } else {
        dispRef.current?.setAttribute("scale", "0");
        el.classList.remove("sz-noising");
        activeTabRef.current = null;
      }
    };
    noiseAnimRef.current = requestAnimationFrame(decay);
  }, []);

  // GSAP dropdown open/close
  useEffect(() => {
    const el = dropRef.current;
    if (!el) return;

    if (dropOpen) {
      gsap.killTweensOf(el);
      gsap.set(el, { display: "flex" });
      gsap.fromTo(
        el,
        { opacity: 0, y: -6, scaleY: 0.92, transformOrigin: "top right" },
        { opacity: 1, y: 0, scaleY: 1, duration: 0.26, ease: "power3.out" }
      );
    } else {
      if (el.style.display === "none") return;
      gsap.killTweensOf(el);
      gsap.to(el, {
        opacity: 0,
        y: -4,
        scaleY: 0.95,
        transformOrigin: "top right",
        duration: 0.15,
        ease: "power2.in",
        onComplete: () => gsap.set(el, { display: "none" }),
      });
    }
  }, [dropOpen]);

  // Outside click
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target as Node) &&
        dropRef.current && !dropRef.current.contains(e.target as Node)
      ) {
        setDropOpen(false);
      }
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  function handleSignOut() {
    logout();
    setInitials("··");
    setIsLoggedIn(false);
    setDropOpen(false);
    window.location.href = "/";
  }

  function handleRegister() {
    setDropOpen(false);
    if (onRegisterClick) onRegisterClick();
    else setRegisterOpen(true);
  }

  function handleLogin() {
    setDropOpen(false);
    setLoginOpen(true);
  }

  function handleLoginSuccess() {
    setLoginOpen(false);
    window.location.href = "/profile";
  }

  const isProfile = pathname === "/profile";

  return (
    <>
      {/* SVG filter defs for noise burst on locked tabs */}
      <svg width="0" height="0" aria-hidden style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <filter id="sz-static" x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              ref={turbRef}
              type="turbulence"
              baseFrequency="0.55 0.47"
              numOctaves="3"
              seed="7"
              result="turbulence"
            />
            <feDisplacementMap
              ref={dispRef}
              in="SourceGraphic"
              in2="turbulence"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <nav
        className="sz-nav"
        onMouseMove={handleNavMouseMove}
        onMouseLeave={handleNavMouseLeave}
      >
        {/* WebGL electromagnetic field — cursor-reactive amber glow */}
        <canvas ref={canvasRef} className="sz-nav-canvas" aria-hidden />

        <div className="sz-nav-tabs">
          <a className="sz-nav-tab sz-brand sz-active" href="/">
            <span className="sz-nav-brandsig" />
            SOCIALIZ
          </a>
          <button
            className="sz-nav-tab sz-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Global L.<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="sz-nav-tab sz-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Hall of Fame<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="sz-nav-tab sz-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Community<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="sz-nav-tab sz-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Tech30<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="sz-nav-tab sz-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Games<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
        </div>

        <div className="sz-nav-right">
          <div className="sz-nav-prof-wrap" ref={wrapRef}>
            <button
              className="sz-nav-prof"
              aria-label="profile"
              onClick={() => setDropOpen((v) => !v)}
            >
              <span>{initials}</span>
            </button>
          </div>
        </div>
      </nav>

      {mounted && createPortal(
        <div ref={dropRef} className="sz-nav-drop" style={{ display: "none" }}>
          <div className="sz-dd-head">NODE STATUS</div>
          {isLoggedIn ? (
            <>
              <a
                href="/profile"
                className={`sz-dd-link${isProfile ? " sz-dd-active" : ""}`}
                onClick={() => setDropOpen(false)}
              >
                View Credential <span>{isProfile ? "●" : "↗"}</span>
              </a>
              <button className="sz-dd-lock">
                Settings <span>LOCKED</span>
              </button>
              <button className="sz-dd-lock">
                Preferences <span>LOCKED</span>
              </button>
              <button onClick={handleSignOut}>
                Sign Out <span>↩</span>
              </button>
            </>
          ) : (
            <>
              <button className="sz-dd-lock">
                View Credential <span>LOCKED</span>
              </button>
              <button onClick={handleRegister}>
                Register <span>→</span>
              </button>
              <button onClick={handleLogin}>
                Login <span>→</span>
              </button>
            </>
          )}
        </div>,
        document.body
      )}

      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={handleLoginSuccess}
      />
      {!onRegisterClick && (
        <EnrollModal
          isOpen={registerOpen}
          onClose={() => setRegisterOpen(false)}
        />
      )}
    </>
  );
}
