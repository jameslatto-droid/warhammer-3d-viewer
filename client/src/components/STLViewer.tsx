/**
 * STLViewer.tsx
 *
 * Inline Three.js 3D viewer for model cards and detail pages.
 * Supports STL (binary + ASCII) and 3MF files.
 *
 * Exposes a `captureScreenshot()` method via ref:
 *   const viewerRef = useRef<STLViewerHandle>(null);
 *   const blob = await viewerRef.current.captureScreenshot();
 *
 * captureScreenshot() captures the current view, starting at a 3/4 angle.
 */

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RotateCcw, Move, Orbit, Maximize, Play, Pause } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAppearance } from "@/contexts/AppearanceContext";
import { appearanceSchema, type Appearance } from "@/lib/appearance";
import { fitDistance, groundModel, rotationToGround } from "@/lib/viewerGeometry";
import { centerAndScaleModel, disposeModel, loadModelObject } from "@/lib/modelGeometry";

// ---------------------------------------------------------------------------
// Public handle type
// ---------------------------------------------------------------------------
export interface STLViewerHandle {
  /**
   * Render the current camera view and return the canvas as a PNG Blob.
   * Returns null if the model hasn't loaded yet.
   */
  captureScreenshot: () => Promise<Blob | null>;
  /** Returns true once the model geometry has finished loading */
  isLoaded: () => boolean;
}

interface STLViewerProps {
  url: string;
  fileType?: "stl" | "3mf";
  className?: string;
  bgColor?: string;
  showControls?: boolean;
  onLoaded?: () => void;
}

type Interaction = "orbit" | "pan" | "base";
type ViewPreset = "hero" | "front" | "back" | "right" | "top";
interface ViewerActions {
  fit: (preset?: ViewPreset) => void;
  rotate: (axis: "x" | "y" | "z") => void;
  reset: () => void;
  configure: () => void;
}

const STLViewer = forwardRef<STLViewerHandle, STLViewerProps>(
  function STLViewer({ url, fileType = "stl", className, bgColor, showControls = false, onLoaded }, ref) {
    const mountRef = useRef<HTMLDivElement>(null);
    const { appearance } = useAppearance();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [renderError, setRenderError] = useState<string | null>(null);
    const [interaction, setInteraction] = useState<Interaction>("orbit");
    const [autoRotate, setAutoRotate] = useState(false);
    const [rendering, setRendering] = useState(appearance.rendering);
    const [ground, setGround] = useState(appearance.ground);
    const [grid, setGrid] = useState(appearance.grid);
    useEffect(() => { setRendering(appearance.rendering); }, [appearance.rendering]);
    useEffect(() => { setGround(appearance.ground); }, [appearance.ground]);
    useEffect(() => { setGrid(appearance.grid); }, [appearance.grid]);
    const onLoadedRef = useRef(onLoaded);
    onLoadedRef.current = onLoaded;
    const captureRef = useRef<(() => Promise<Blob | null>) | null>(null);
    const actionsRef = useRef<ViewerActions | null>(null);
    const loadedRef = useRef(false);
    const optionsRef = useRef({ appearance, rendering, ground, grid, interaction, autoRotate, bgColor });
    optionsRef.current = { appearance, rendering, ground, grid, interaction, autoRotate, bgColor };
    useEffect(() => {
      actionsRef.current?.configure();
    }, [appearance, rendering, ground, grid, interaction, autoRotate, bgColor]);

    useImperativeHandle(ref, () => ({
      isLoaded: () => loadedRef.current,
      captureScreenshot: async (): Promise<Blob | null> => {
        if (!loadedRef.current || !captureRef.current) return null;
        return captureRef.current();
      },
    }));

    useEffect(() => {
      const el = mountRef.current;
      if (!el) return;

      let animId = 0;
      let cancelled = false;
      setLoading(true);
      setError(null);
      setRenderError(null);
      setInteraction("orbit");
      setAutoRotate(false);
      loadedRef.current = false;
      const width = el.clientWidth || 300;
      const height = el.clientHeight || 300;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 100);
      camera.position.set(4, 3, 5);
      const hemisphere = new THREE.HemisphereLight(0xffffff, 0x344055, 1.4);
      scene.add(hemisphere);
      const key = new THREE.DirectionalLight(0xffffff, 3);
      key.position.set(5, 8, 5);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 30 });
      key.shadow.normalBias = 0.025;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xbad5ff, 1);
      fill.position.set(-4, 2, -3);
      scene.add(fill);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      } catch (cause) {
        console.error("[STLViewer] Could not initialize WebGL:", cause);
        setError("3D rendering is unavailable. Check browser hardware acceleration.");
        setLoading(false);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, showControls ? 2 : 1));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.tabIndex = 0;
      renderer.domElement.setAttribute("aria-label", "Interactive 3D model");
      el.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.minDistance = 0.15;
      controls.maxDistance = 60;
      controls.listenToKeyEvents(renderer.domElement);
      const material = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 });
      let mesh: THREE.Object3D | null = null;
      const floorMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.005;
      floor.receiveShadow = true;
      scene.add(floor);
      const floorGrid = new THREE.GridHelper(12, 24, 0x778899, 0x445566);
      floorGrid.position.y = 0.001;
      scene.add(floorGrid);
      let composer: EffectComposer | null = null;
      let ao: SSAOPass | null = null;
      let output: OutputPass | null = null;
      let activeRendering: Appearance["rendering"] | null = null;

      const disposeComposer = () => {
        ao?.dispose();
        output?.dispose();
        composer?.dispose();
        composer = null; ao = null; output = null;
      };
      const configure = () => {
        const options = optionsRef.current;
        const mode = showControls ? options.rendering : "shaded";
        const background = new THREE.Color(options.bgColor ?? options.appearance.viewerBackground);
        scene.background = background;
        material.color.set(options.appearance.modelColor);
        material.wireframe = mode === "wireframe";
        material.needsUpdate = true;
        floorMaterial.color.copy(background).lerp(new THREE.Color(0xffffff), 0.06);
        floor.visible = showControls && options.ground;
        floorGrid.visible = showControls && options.grid;
        controls.enabled = options.interaction !== "base";
        controls.autoRotate = options.autoRotate && options.interaction !== "base";
        controls.mouseButtons.LEFT = options.interaction === "pan" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
        if (mode !== activeRendering) {
          disposeComposer();
          setRenderError(null);
          renderer.shadowMap.enabled = mode === "studio";
          if (mode === "studio") {
            try {
              composer = new EffectComposer(renderer);
              composer.addPass(new RenderPass(scene, camera));
              ao = new SSAOPass(scene, camera, el.clientWidth, el.clientHeight);
              ao.kernelRadius = 8;
              ao.minDistance = 0.001;
              ao.maxDistance = 0.08;
              composer.addPass(ao);
              output = new OutputPass();
              composer.addPass(output);
            } catch (cause) {
              console.error("[STLViewer] Could not enable studio rendering:", cause);
              setRenderError("Studio rendering could not start. Select Shaded to try the simpler renderer.");
            }
          }
          activeRendering = mode;
        }
      };
      const fit = (preset: ViewPreset = "hero") => {
        if (!mesh) return;
        const bounds = new THREE.Box3().setFromObject(mesh);
        const sphere = bounds.getBoundingSphere(new THREE.Sphere());
        controls.target.copy(sphere.center);
        const directions: Record<ViewPreset, THREE.Vector3> = {
          hero: new THREE.Vector3(1, 0.7, 1.4), front: new THREE.Vector3(0, 0, 1),
          back: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0),
          top: new THREE.Vector3(0, 1, 0.001),
        };
        camera.position.copy(sphere.center).add(directions[preset].normalize().multiplyScalar(fitDistance(sphere.radius, camera.aspect)));
        camera.lookAt(controls.target);
        controls.update();
      };
      actionsRef.current = {
        fit,
        rotate: axis => {
          if (!mesh) return;
          mesh.rotateOnWorldAxis(new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0), Math.PI / 2);
          groundModel(mesh);
          fit();
        },
        reset: () => {
          if (!mesh) return;
          mesh.rotation.set(-Math.PI / 2, 0, 0);
          groundModel(mesh);
          fit();
          setInteraction("orbit");
          setAutoRotate(false);
        },
        configure,
      };
      const onPickBase = (event: PointerEvent) => {
        if (!mesh || optionsRef.current.interaction !== "base") return;
        const rect = renderer.domElement.getBoundingClientRect();
        const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObject(mesh, true)[0];
        if (!hit?.face) { toast.info("Click a surface of the model to choose its base."); return; }
        try {
          const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld));
          mesh.quaternion.copy(rotationToGround(normal, mesh.quaternion));
          groundModel(mesh);
          fit();
          setInteraction("orbit");
          setGround(true);
        } catch (cause) {
          console.error("[STLViewer] Could not set base:", cause);
          toast.error("That face cannot be used as the base. Choose another surface.");
        }
      };
      renderer.domElement.addEventListener("pointerup", onPickBase);
      const request = new AbortController();

      configure();
      fetch(url, { signal: request.signal })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then(async (buf) => {
          if (cancelled) return;
          const model = loadModelObject(buf, fileType);
          if (cancelled) {
            disposeModel(model);
            return;
          }
          centerAndScaleModel(model);
          model.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            const previousMaterials = Array.isArray(child.material) ? child.material : [child.material];
            previousMaterials.forEach(previous => previous.dispose());
            child.material = material;
            child.castShadow = true;
            child.receiveShadow = true;
          });
          mesh = model;
          mesh.rotation.x = -Math.PI / 2;
          scene.add(mesh);
          groundModel(mesh);
          fit();
          loadedRef.current = true;
          setLoading(false);
          onLoadedRef.current?.();
        })
        .catch((err) => {
          if (cancelled) return;
          console.warn("[STLViewer] Load error:", err);
          setError(`Could not load ${fileType.toUpperCase()}: ${err instanceof Error ? err.message : "Unknown error"}`);
          setLoading(false);
        });

      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        composer?.setSize(w, h);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(el);
      const draw = () => { if (composer) composer.render(); else renderer.render(scene, camera); };
      captureRef.current = () => {
        const background = scene.background;
        const color = material.color.clone();
        const wireframe = material.wireframe;
        const groundColor = hemisphere.groundColor.clone();
        const fillColor = fill.color.clone();
        const lightIntensity = [hemisphere.intensity, key.intensity, fill.intensity];
        const floorVisible = floor.visible;
        const gridVisible = floorGrid.visible;
        const clearColor = renderer.getClearColor(new THREE.Color()).clone();
        const clearAlpha = renderer.getClearAlpha();
        try {
          scene.background = null;
          material.color.set(0xffffff);
          material.wireframe = false;
          hemisphere.groundColor.set(0xffffff);
          fill.color.set(0xffffff);
          hemisphere.intensity = 0.6;
          key.intensity = 1.5;
          fill.intensity = 0.4;
          floor.visible = false;
          floorGrid.visible = false;
          renderer.setClearColor(0x000000, 0);
          renderer.render(scene, camera);
          return new Promise<Blob | null>((resolve) => renderer.domElement.toBlob(resolve, "image/png"));
        } finally {
          scene.background = background;
          material.color.copy(color);
          material.wireframe = wireframe;
          hemisphere.groundColor.copy(groundColor);
          fill.color.copy(fillColor);
          [hemisphere.intensity, key.intensity, fill.intensity] = lightIntensity;
          floor.visible = floorVisible;
          floorGrid.visible = gridVisible;
          renderer.setClearColor(clearColor, clearAlpha);
          draw();
        }
      };
      let previousFrame = performance.now();
      const animate = () => {
        animId = requestAnimationFrame(animate);
        const now = performance.now();
        controls.update(Math.min((now - previousFrame) / 1000, 0.1));
        previousFrame = now;
        draw();
      };
      animate();

      return () => {
        cancelled = true;
        request.abort();
        cancelAnimationFrame(animId);
        observer.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener("pointerup", onPickBase);
        if (mesh) disposeModel(mesh);
        else material.dispose();
        floor.geometry.dispose();
        floorMaterial.dispose();
        floorGrid.geometry.dispose();
        const gridMaterials = Array.isArray(floorGrid.material) ? floorGrid.material : [floorGrid.material];
        gridMaterials.forEach(item => item.dispose());
        key.shadow.dispose();
        disposeComposer();
        renderer.dispose();
        renderer.forceContextLoss();
        if (renderer.domElement && el.contains(renderer.domElement)) {
          el.removeChild(renderer.domElement);
        }
        captureRef.current = null;
        actionsRef.current = null;
        loadedRef.current = false;
      };
    }, [url, fileType, showControls]);

    const toolClass = "flex items-center justify-center gap-1 rounded-md border border-border px-2 py-1.5 text-[11px] hover:bg-secondary disabled:opacity-40";
    return (
      <div role="region" aria-label="3D model viewer" className={cn("relative flex flex-col overflow-hidden", className)}>
        <div ref={mountRef} className="min-h-0 w-full flex-1" />
        {showControls && (
          <div className="shrink-0 space-y-1.5 border-t border-border bg-card p-2" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
            <div className="flex flex-wrap items-center gap-1">
              <button type="button" aria-pressed={interaction === "orbit"} onClick={() => setInteraction("orbit")} className={cn(toolClass, interaction === "orbit" && "bg-primary/15 text-primary")}><Orbit className="size-3.5" /> Orbit</button>
              <button type="button" aria-pressed={interaction === "pan"} onClick={() => setInteraction("pan")} className={cn(toolClass, interaction === "pan" && "bg-primary/15 text-primary")}><Move className="size-3.5" /> Pan</button>
              <select aria-label="Camera view" defaultValue="" className={toolClass} onChange={event => {
                const value = event.target.value;
                if (value === "hero" || value === "front" || value === "back" || value === "right" || value === "top") actionsRef.current?.fit(value);
                event.currentTarget.value = "";
              }}>
                <option value="" disabled>View…</option><option value="hero">3/4 view</option><option value="front">Front</option><option value="back">Back</option><option value="right">Right</option><option value="top">Top</option>
              </select>
              <button type="button" disabled={loading} onClick={() => actionsRef.current?.fit()} className={toolClass}><Maximize className="size-3.5" /> Fit</button>
              <button type="button" aria-label={autoRotate ? "Stop auto orbit" : "Start auto orbit"} aria-pressed={autoRotate} onClick={() => setAutoRotate(value => !value)} className={toolClass}>{autoRotate ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}</button>
              <button type="button" disabled={loading} onClick={() => actionsRef.current?.reset()} className={toolClass}><RotateCcw className="size-3.5" /> Reset</button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {(["x", "y", "z"] as const).map(axis => <button key={axis} type="button" disabled={loading} onClick={() => actionsRef.current?.rotate(axis)} className={toolClass}>Rotate {axis.toUpperCase()} 90°</button>)}
              <button type="button" disabled={loading} aria-pressed={interaction === "base"} onClick={() => { setInteraction(value => value === "base" ? "orbit" : "base"); setAutoRotate(false); }} className={cn(toolClass, interaction === "base" && "bg-primary/15 text-primary")}>Set base</button>
              <label className="flex items-center gap-1 px-1 text-[11px]"><input type="checkbox" checked={ground} onChange={event => setGround(event.target.checked)} /> Ground</label>
              <label className="flex items-center gap-1 px-1 text-[11px]"><input type="checkbox" checked={grid} onChange={event => setGrid(event.target.checked)} /> Grid</label>
              <select aria-label="Rendering mode" value={rendering} className={toolClass} onChange={event => setRendering(appearanceSchema.shape.rendering.parse(event.target.value))}>
                <option value="shaded">Shaded</option><option value="studio">Studio (shadow + AO)</option><option value="wireframe">Wireframe</option>
              </select>
            </div>
            <p role="status" className="text-[10px] text-muted-foreground">{interaction === "base" ? "Click the face you want to place on the ground. Click Set base again to cancel." : "Drag to orbit or pan · wheel to zoom · right-drag to pan · two fingers to pan/zoom"}</p>
          </div>
        )}
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-secondary/80 text-muted-foreground text-xs gap-2">
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span>Loading 3D model…</span>
          </div>
        )}
        {(error || renderError) && (
          <div className={cn("absolute inset-x-0 top-0 flex items-center justify-center bg-secondary/80 p-3 text-center text-muted-foreground text-xs", showControls ? "bottom-32" : "bottom-0")}>
            {error || renderError}
          </div>
        )}
        {!showControls && !loading && !error && (
          <div className="absolute bottom-1 right-1 text-[10px] text-muted-foreground/50 pointer-events-none select-none">
            drag to orbit · scroll to zoom
          </div>
        )}
      </div>
    );
  }
);

export default STLViewer;
