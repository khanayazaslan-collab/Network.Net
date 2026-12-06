import { useEffect, useRef } from "react";
import { Platform, View, type ViewProps } from "react-native";
import type { Mesh } from "three";

type SnakeCell = { x: number; y: number };
type Props = {
  snake: SnakeCell[];
  food: SnakeCell;
  bonus: SnakeCell | null;
  size: number;
  colors: {
    background: string;
    surface: string;
    border: string;
    accent: string;
    success: string;
    error: string;
    warning: string;
  };
  onTouchStart?: ViewProps["onTouchStart"];
  onTouchEnd?: ViewProps["onTouchEnd"];
};

type SceneHandle = {
  draw: () => void;
};

export default function Snake3DScene({
  snake,
  food,
  bonus,
  size,
  colors,
  onTouchStart,
  onTouchEnd,
}: Props) {
  const containerRef = useRef<View>(null);
  const sceneRef = useRef<SceneHandle | null>(null);
  const latestRef = useRef({ snake, food, bonus });
  latestRef.current = { snake, food, bonus };

  useEffect(() => {
    if (Platform.OS !== "web") return;
    let disposed = false;
    let frame = 0;
    let renderer: import("three").WebGLRenderer | undefined;
    let resize: (() => void) | undefined;

    void import("three")
      .then((THREE) => {
        if (disposed) return;
        const host = containerRef.current as unknown as HTMLDivElement | null;
        if (!host) return;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(colors.background);
        const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
        camera.position.set(0, 15, 13);
        camera.lookAt(0, 0, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        host.appendChild(renderer.domElement);

        const ambient = new THREE.HemisphereLight(
          "#FFFFFF",
          colors.background,
          2.2,
        );
        scene.add(ambient);
        const keyLight = new THREE.DirectionalLight("#FFFFFF", 2.6);
        keyLight.position.set(-5, 12, 8);
        keyLight.castShadow = true;
        scene.add(keyLight);

        const floor = new THREE.Mesh(
          new THREE.BoxGeometry(18.4, 0.34, 18.4),
          new THREE.MeshStandardMaterial({
            color: colors.surface,
            roughness: 0.83,
            metalness: 0.08,
          }),
        );
        floor.position.y = -0.3;
        floor.receiveShadow = true;
        scene.add(floor);

        const grid = new THREE.GridHelper(18, 18, colors.border, colors.border);
        grid.position.y = -0.11;
        scene.add(grid);
        const pieces = new THREE.Group();
        scene.add(pieces);

        const draw = () => {
          while (pieces.children.length) {
            const child = pieces.children[0] as Mesh;
            pieces.remove(child);
            child.geometry.dispose();
            const material = child.material;
            if (Array.isArray(material))
              material.forEach((entry) => entry.dispose());
            else material.dispose();
          }

          const current = latestRef.current;
          current.snake.forEach((part, index) => {
            const head = index === 0;
            const mesh = new THREE.Mesh(
              new THREE.BoxGeometry(
                head ? 0.82 : 0.76,
                head ? 0.54 : 0.42,
                head ? 0.82 : 0.76,
              ),
              new THREE.MeshStandardMaterial({
                color: head ? colors.accent : colors.success,
                emissive: head ? colors.accent : colors.success,
                emissiveIntensity: head ? 0.16 : 0.07,
                roughness: 0.3,
                metalness: 0.12,
              }),
            );
            mesh.position.set(
              -9 + part.x + 0.5,
              head ? 0.19 : 0.13,
              -9 + part.y + 0.5,
            );
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            pieces.add(mesh);
          });

          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.35, 20, 20),
            new THREE.MeshStandardMaterial({
              color: colors.error,
              emissive: colors.error,
              emissiveIntensity: 0.4,
              roughness: 0.25,
            }),
          );
          orb.position.set(
            -9 + current.food.x + 0.5,
            0.32,
            -9 + current.food.y + 0.5,
          );
          orb.castShadow = true;
          pieces.add(orb);
          if (current.bonus) {
            const crystal = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.38, 0),
              new THREE.MeshStandardMaterial({
                color: colors.warning,
                emissive: colors.warning,
                emissiveIntensity: 0.48,
                metalness: 0.2,
                roughness: 0.25,
              }),
            );
            crystal.position.set(
              -9 + current.bonus.x + 0.5,
              0.42,
              -9 + current.bonus.y + 0.5,
            );
            crystal.castShadow = true;
            pieces.add(crystal);
          }
        };

        sceneRef.current = { draw };
        draw();

        resize = () => {
          if (!renderer) return;
          const bounds = host.getBoundingClientRect();
          if (bounds.width <= 0 || bounds.height <= 0) return;
          renderer.setSize(bounds.width, bounds.height, false);
          camera.aspect = bounds.width / bounds.height;
          camera.updateProjectionMatrix();
        };
        resize();

        const animate = () => {
          if (disposed || !renderer) return;
          renderer.render(scene, camera);
          frame = window.requestAnimationFrame(animate);
        };
        animate();
        window.addEventListener("resize", resize);
      })
      .catch((error: unknown) => {
        console.error("[games] 3D snake scene failed to initialize", error);
      });

    return () => {
      disposed = true;
      if (frame) window.cancelAnimationFrame(frame);
      if (resize) window.removeEventListener("resize", resize);
      sceneRef.current = null;
      renderer?.dispose();
      const host = containerRef.current as unknown as HTMLDivElement | null;
      if (host && renderer?.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [
    colors.accent,
    colors.background,
    colors.border,
    colors.error,
    colors.success,
    colors.surface,
    colors.warning,
    size,
  ]);

  useEffect(() => {
    sceneRef.current?.draw();
  }, [bonus, food, snake]);

  if (Platform.OS !== "web") return null;
  return (
    <View
      ref={containerRef}
      accessibilityLabel="Yılan 3B oyun alanı"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        width: size,
        height: size,
        overflow: "hidden",
        borderRadius: 18,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
        touchAction: "none" as never,
      }}
    />
  );
}
