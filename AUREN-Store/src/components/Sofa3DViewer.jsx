
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "meshoptimizer";
import { useSettings } from "../context/SettingsContext";
import { PLACEHOLDER_IMAGE } from "../config/store";
import { isWebGLAvailable } from "../utils/webgl";
import { PlusIcon } from "./Icons";

// Fabric color options
const SWATCHES = [
  { id: "charcoal", labelKey: "swatchCharcoal", color: "#55524d" },
  { id: "sand", labelKey: "swatchSand", color: "#bfa98e" },
  { id: "olive", labelKey: "swatchOlive", color: "#5d6b53" },
  { id: "terracotta", labelKey: "swatchTerracotta", color: "#b85a31" },
  { id: "ivory", labelKey: "swatchIvory", color: "#e7dfd1" },
];

const NORD_SOFA_MODEL = "/models/nord-sofa.glb";

// Vertical rotation limits
const MAX_VERTICAL_ROTATION = Math.PI / 2.2;

// Tint texture while preserving brightness and texture details
function createTintedTexture(originalTexture, colorHex) {
  if (!originalTexture?.image) return null;

  const image = originalTexture.image;
  const canvas = document.createElement("canvas");

  canvas.width = image.width || image.videoWidth;
  canvas.height = image.height || image.videoHeight;

  if (!canvas.width || !canvas.height) return null;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  try {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const pixels = imageData.data;
    const hex = colorHex.replace("#", "");

    const targetR = parseInt(hex.substring(0, 2), 16);
    const targetG = parseInt(hex.substring(2, 4), 16);
    const targetB = parseInt(hex.substring(4, 6), 16);

    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      const luminance =
        (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const brightness = 0.65 + luminance * 0.35;

      pixels[i] = targetR * brightness;
      pixels[i + 1] = targetG * brightness;
      pixels[i + 2] = targetB * brightness;
    }

    ctx.putImageData(imageData, 0, 0);

    // Do NOT clone the original texture: Texture.clone() shares the
    // same Source, so assigning .image would overwrite the original's
    // pixels too — and "Original" could never restore the true colours
    // (and re-tinting would tint the already-tinted canvas). A fresh
    // CanvasTexture keeps the original texture untouched.
    const tintedTexture = new THREE.CanvasTexture(canvas);

    tintedTexture.colorSpace = THREE.SRGBColorSpace;
    tintedTexture.wrapS = originalTexture.wrapS;
    tintedTexture.wrapT = originalTexture.wrapT;
    tintedTexture.repeat.copy(originalTexture.repeat);
    tintedTexture.offset.copy(originalTexture.offset);
    tintedTexture.anisotropy = originalTexture.anisotropy;

    return tintedTexture;
  } catch (error) {
    console.error("Failed to tint sofa texture:", error);
    return null;
  }
}

// Dispose model resources
function disposeObject(root) {
  if (!root) return;

  const texturesToDispose = new Set();

  root.traverse((node) => {
    if (!node.isMesh) return;

    node.geometry?.dispose();

    const materials = Array.isArray(node.material)
      ? node.material
      : [node.material];

    materials.forEach((material) => {
      if (!material) return;

      Object.values(material).forEach((value) => {
        if (value?.isTexture) {
          texturesToDispose.add(value);
        }
      });

      if (material.userData?.originalMap) {
        texturesToDispose.add(material.userData.originalMap);
      }

      if (material.userData?.tintedMap) {
        texturesToDispose.add(material.userData.tintedMap);
      }

      material.dispose();
    });
  });

  texturesToDispose.forEach((texture) => {
    texture.dispose();
  });
}

export default function Sofa3DViewer({ onAddNord }) {
  const { t } = useSettings();

  const canvasRef = useRef(null);
  const stageRef = useRef(null);

  const modelRef = useRef(null);

  // Horizontal + vertical rotation
  const rotationRef = useRef({
    targetY: -0.5,
    targetX: 0,
  });

  const [activeSwatch, setActiveSwatch] = useState(
    SWATCHES[0]
  );

  const [status, setStatus] = useState("loading");

  // Select fabric color (null = the sofa's original colours).
  const handleSelectColor = (swatch) => {
    setActiveSwatch(swatch);
  };

  // Keyboard rotation
  const handleKeyDown = (e) => {
    // Arrow keys scroll the page by default; the stage is focused
    // for rotation, so stop the scroll while rotating.
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
    }

    const rotationSpeed = 0.25;

    if (e.key === "ArrowLeft") {
      rotationRef.current.targetY -= rotationSpeed;
    }

    if (e.key === "ArrowRight") {
      rotationRef.current.targetY += rotationSpeed;
    }

    if (e.key === "ArrowUp") {
      rotationRef.current.targetX -= rotationSpeed;

      rotationRef.current.targetX = THREE.MathUtils.clamp(
        rotationRef.current.targetX,
        -MAX_VERTICAL_ROTATION,
        MAX_VERTICAL_ROTATION
      );
    }

    if (e.key === "ArrowDown") {
      rotationRef.current.targetX += rotationSpeed;

      rotationRef.current.targetX = THREE.MathUtils.clamp(
        rotationRef.current.targetX,
        -MAX_VERTICAL_ROTATION,
        MAX_VERTICAL_ROTATION
      );
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;

    if (!canvas || !stage) return undefined;

    let disposed = false;
    let frameId = 0;
    let loadedRoot = null;

    let visible = true;
    let dragging = false;

    let lastX = 0;
    let lastY = 0;

    let currentRotY = rotationRef.current.targetY;
    let currentRotX = rotationRef.current.targetX;

    setStatus("loading");

    // WebGL off (old driver, hardware acceleration disabled, remote desktop...)?
    // Do not even try: THREE throws and the whole page would go blank.
    if (!isWebGLAvailable()) {
      console.warn("WebGL is not available here - showing the sofa photo instead of the 3D view.");
      setStatus("error");
      return undefined;
    }

    // Scene
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      32,
      1,
      0.1,
      100
    );

    camera.position.set(0, 2.6, 8.2);
    camera.lookAt(0, 0.6, 0);

    // Renderer (guarded: a failed context must not crash the page)
    let renderer;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
      });
    } catch (error) {
      console.warn("Could not create the WebGL renderer - showing the sofa photo instead.", error);
      setStatus("error");
      return undefined;
    }

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // KTX2 support
    const ktx2Loader = new KTX2Loader();

    ktx2Loader.setTranscoderPath("/basis/");
    ktx2Loader.detectSupport(renderer);

    // Lighting
    scene.add(
      new THREE.HemisphereLight(
        0xffffff,
        0xb5a994,
        2.2
      )
    );

    const keyLight = new THREE.DirectionalLight(
      0xffffff,
      3.0
    );

    keyLight.position.set(4, 6, 5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(
      0xffffff,
      1.3
    );

    fillLight.position.set(-4, 3, -3);
    scene.add(fillLight);

    // Ground shadow
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.ShadowMaterial({
        opacity: 0.13,
      })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.2;
    ground.receiveShadow = true;

    scene.add(ground);

    // Model group
    const sofaGroup = new THREE.Group();
    scene.add(sofaGroup);

    modelRef.current = null;

    // GLTF Loader
    const loader = new GLTFLoader();

    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.setKTX2Loader(ktx2Loader);

    loader.load(
      NORD_SOFA_MODEL,

      (gltf) => {
        if (disposed) {
          disposeObject(gltf.scene);
          return;
        }

        loadedRoot = gltf.scene;
        modelRef.current = loadedRoot;

        // Prepare model materials
        loadedRoot.traverse((node) => {
          if (!node.isMesh) return;

          node.castShadow = true;
          node.receiveShadow = true;

          const materials = Array.isArray(node.material)
            ? node.material
            : [node.material];

          materials.forEach((material) => {
            if (!material) return;

            if (material.map) {
              material.userData.originalMap = material.map;
            }

            if (material.color) {
              material.userData.originalColor =
                material.color.clone();
            }
          });
        });

        // Center model
        const bounds = new THREE.Box3().setFromObject(
          loadedRoot
        );

        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());

        loadedRoot.position.sub(center);

        // Normalize model scale
        const maxDimension =
          Math.max(size.x, size.y, size.z) || 1;

        loadedRoot.scale.setScalar(
          2.6 / maxDimension
        );

        sofaGroup.add(loadedRoot);

        // Fix 4 (home viewer) — the shadow plane was at y = -0.2,
        // above the sofa's base, so it sliced through the model.
        // Keep the sofa centred on the origin (its rotation pivot)
        // and drop the ground to the model's actual base instead.
        const fittedBounds = new THREE.Box3().setFromObject(
          loadedRoot
        );
        ground.position.y = fittedBounds.min.y;

        sofaGroup.rotation.y = rotationRef.current.targetY;
        sofaGroup.rotation.x = rotationRef.current.targetX;

        setStatus("ready");
      },

      undefined,

      (error) => {
        console.error(
          "Home Nord Sofa 3D model failed to load:",
          NORD_SOFA_MODEL,
          error
        );

        if (!disposed) {
          setStatus("error");
        }
      }
    );

    // Resize
    const handleResize = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight || 360;

      if (!width || !height) return;

      renderer.setSize(width, height, false);

      camera.aspect = width / height;

      camera.position.z = width < 480 ? 11.5 : 8.2;

      // Re-aim after moving the camera, or the framing drifts
      // (same target as the initial lookAt above).
      camera.lookAt(0, 0.6, 0);

      camera.updateProjectionMatrix();
    };

    const resizeObserver = new ResizeObserver(handleResize);

    resizeObserver.observe(stage);
    handleResize();

    // ----- HORIZONTAL + VERTICAL ROTATION -----
    canvas.style.cursor = "grab";

    // Allow dragging in both directions
    canvas.style.touchAction = "none";

    const onDown = (e) => {
      dragging = true;

      lastX = e.clientX;
      lastY = e.clientY;

      canvas.style.cursor = "grabbing";

      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
      }
    };

    const onMove = (e) => {
      if (!dragging) return;

      const deltaX = e.clientX - lastX;
      const deltaY = e.clientY - lastY;

      // Horizontal rotation: unlimited 360 degrees
      rotationRef.current.targetY += deltaX * 0.015;

      // Vertical rotation: up and down
      rotationRef.current.targetX += deltaY * 0.015;

      // Prevent excessive vertical flipping
      rotationRef.current.targetX = THREE.MathUtils.clamp(
        rotationRef.current.targetX,
        -MAX_VERTICAL_ROTATION,
        MAX_VERTICAL_ROTATION
      );

      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onUp = (e) => {
      dragging = false;
      canvas.style.cursor = "grab";

      if (
        canvas.hasPointerCapture &&
        canvas.hasPointerCapture(e.pointerId)
      ) {
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("lostpointercapture", onUp);

    // Pause when off-screen
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      {
        threshold: 0.05,
      }
    );

    observer.observe(stage);

    // Reduced motion
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // Animation
    const animate = () => {
      frameId = requestAnimationFrame(animate);

      if (!visible) return;

      // Automatic horizontal rotation when user is not dragging
      if (!dragging && !reduceMotion) {
        rotationRef.current.targetY += 0.003;
      }

      // Smooth horizontal rotation
      currentRotY +=
        (rotationRef.current.targetY - currentRotY) * 0.08;

      // Smooth vertical rotation
      currentRotX +=
        (rotationRef.current.targetX - currentRotX) * 0.08;

      sofaGroup.rotation.y = currentRotY;
      sofaGroup.rotation.x = currentRotX;

      renderer.render(scene, camera);
    };

    animate();

    // Cleanup
    return () => {
      disposed = true;

      cancelAnimationFrame(frameId);

      resizeObserver.disconnect();
      observer.disconnect();

      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("lostpointercapture", onUp);

      scene.remove(sofaGroup);

      disposeObject(loadedRoot);

      ground.geometry.dispose();
      ground.material.dispose();

      ktx2Loader.dispose();

      renderer.dispose();

      modelRef.current = null;
    };
  }, []);

  // ----- Fabric color customization -----
  useEffect(() => {
    const root = modelRef.current;

    if (!root || status !== "ready") return;

    root.traverse((node) => {
      if (!node.isMesh) return;

      const materials = Array.isArray(node.material)
        ? node.material
        : [node.material];

      materials.forEach((material) => {
        if (!material?.color) return;

        const originalMap = material.userData.originalMap;

        // Dispose any previous tint, then restore the original
        // texture / colour BEFORE creating a new tint, so a failed
        // tint never leaves the material pointing at a disposed
        // texture.
        if (material.userData.tintedMap) {
          material.userData.tintedMap.dispose();
          material.userData.tintedMap = null;
        }

        if (originalMap) {
          material.map = originalMap;
        }

        if (material.userData.originalColor) {
          material.color.copy(material.userData.originalColor);
        }

        // Original (no swatch): the restore above is the whole job.
        if (activeSwatch === null) {
          material.needsUpdate = true;
          return;
        }

        if (originalMap) {
          const tintedMap = createTintedTexture(
            originalMap,
            activeSwatch.color
          );

          if (tintedMap) {
            material.map = tintedMap;
            material.userData.tintedMap = tintedMap;

            material.color.set("#ffffff");
            material.needsUpdate = true;
          }
        } else {
          material.color.set(activeSwatch.color);
          material.needsUpdate = true;
        }
      });
    });
  }, [activeSwatch, status]);

  return (
    <section
      className="section-pad section-divider bg-elevated"
      id="viewer"
    >
      <div className="container">
        <div className="row align-items-center g-5">

          {/* Left: text and color picker */}
          <div className="col-lg-5">
            <span className="eyebrow eyebrow-left">
              {t.viewerEyebrow}
            </span>

            <h2 className="sec-title">
              {t.viewerTitle1} <em>{t.viewerTitle2}</em>
            </h2>

            <p className="sec-desc mb-4">
              {t.viewerDesc}
            </p>

            <div
              className="swatch-row"
              role="radiogroup"
              aria-label={t.aFabric}
            >
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  role="radio"
                  aria-checked={
                    activeSwatch?.id === swatch.id
                  }
                  aria-label={t[swatch.labelKey]}
                  title={t[swatch.labelKey]}
                  className={`swatch-btn ${
                    activeSwatch?.id === swatch.id
                      ? "active"
                      : ""
                  }`}
                  style={{
                    backgroundColor: swatch.color,
                  }}
                  onClick={() => handleSelectColor(swatch)}
                />
              ))}
            </div>

            <p className="swatch-name">
              {t[activeSwatch.labelKey]}
            </p>

            <button
              type="button"
              className="btn-primary-auren"
              onClick={onAddNord}
            >
              <span>{t.addNord}</span>

              <span className="btn-icon">
                <PlusIcon size={18} />
              </span>
            </button>
          </div>

          {/* Right: real Nord Sofa model */}
          <div className="col-lg-7">
            <div
              className="viewer-stage"
              ref={stageRef}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              aria-label={t.viewerHint}
            >
              <canvas
                ref={canvasRef}
                className="viewer-canvas"
              />

              {status === "loading" && (
                <div className="viewer-message">
                  Loading 3D model…
                </div>
              )}

              {status === "error" && (
                <div className="viewer-message viewer-message--fallback">
                  <img
                    src="/images/products/nord-sofa.png"
                    alt=""
                    className="slot-poster"
                    onError={(event) => {
                      event.currentTarget.src = PLACEHOLDER_IMAGE;
                    }}
                  />
                  <span className="viewer-fallback-text">
                    The 3D preview could not start here. Showing the Nord sofa photo instead.
                  </span>
                </div>
              )}

              <span className="viewer-hint">
                {t.viewerHint}
              </span>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
