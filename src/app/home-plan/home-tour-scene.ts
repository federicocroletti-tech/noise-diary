import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { roomCeiling, roomWalls } from './home-plan-3d.geometry';
import { roomOutline } from './home-plan.geometry';
import { HomePoint, HomeRoom } from './home-plan.model';
import { TourLayout } from './home-tour-path';

export interface TourPose extends HomePoint {
  yaw: number;
  pitch: number;
  eye: number;
}

const M = 0.01;

function floorTexture(tile: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossibile preparare le superfici 3D.');
  }
  let seed = 1907;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  if (tile) {
    ctx.fillStyle = '#a7aea9';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 128) {
      for (let x = 0; x < 256; x += 128) {
        ctx.fillStyle = `hsl(44 12% ${72 + random() * 7}%)`;
        ctx.fillRect(x + 1, y + 1, 126, 126);
      }
    }
  } else {
    for (let row = 0; row < 5; row += 1) {
      const y = Math.round((row * 256) / 5);
      ctx.fillStyle = `hsl(32 33% ${61 + random() * 9}%)`;
      ctx.fillRect(0, y, 256, 52);
      ctx.fillStyle = '#664a2a73';
      ctx.fillRect(0, y, 256, 1);
      ctx.fillRect(Math.round(random() * 255), y, 1, 51);
      for (let line = 0; line < 13; line += 1) {
        ctx.fillStyle = random() > 0.55 ? '#59351514' : '#fff1d516';
        const x = random() * 256;
        const stripe = y + 1 + random() * 48;
        const width = 20 + random() * 150;
        ctx.fillRect(x, stripe, width, 1);
        if (x + width > 256) ctx.fillRect(x - 256, stripe, width, 1);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(tile ? 0.95 : 0.48, tile ? 0.95 : 0.9);
  return texture;
}

function surface(room: HomeRoom): ShapeGeometry {
  const shape = new Shape();
  roomOutline(room).forEach((vertex, index) => {
    const x = (room.x + vertex.x * room.width) * M;
    const y = -(room.y + vertex.y * room.height) * M;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

export class HomeTourScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(70, 1, 0.025, 150);
  private readonly renderer: WebGLRenderer;
  private readonly textures: CanvasTexture[] = [];
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly geometries = new Set<BoxGeometry | ShapeGeometry>();

  constructor(canvas: HTMLCanvasElement, layout: TourLayout) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    try {
      this.build(layout);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private material(options: ConstructorParameters<typeof MeshStandardMaterial>[0]) {
    const material = new MeshStandardMaterial(options);
    this.materials.push(material);
    return material;
  }

  private build(layout: TourLayout): void {
    const sky = new Color('#c1d5e2');
    this.scene.background = sky;
    this.scene.fog = new Fog(sky, 22, 65);
    this.scene.add(new HemisphereLight('#fff7ea', '#a4aeb7', 1.6));
    this.scene.add(new AmbientLight('#fff7ed', 0.52));
    const daylight = new DirectionalLight('#fff0dc', 1.35);
    daylight.position.set(4, 7, -3);
    this.scene.add(daylight);

    const wood = floorTexture(false);
    this.textures.push(wood);
    const tiles = floorTexture(true);
    this.textures.push(tiles);
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.forEach((texture) => (texture.anisotropy = anisotropy));
    const floorWood = this.material({ map: wood, roughness: 0.74 });
    const floorTile = this.material({ map: tiles, roughness: 0.83 });
    const ceiling = this.material({ color: '#f5f1e9', roughness: 1, side: DoubleSide });
    const plaster = this.material({ color: '#d9d3c6', roughness: 0.92 });
    const bathWall = this.material({ color: '#c4d5d0', roughness: 0.83 });
    const trim = this.material({ color: '#b1a698', roughness: 0.8 });
    const glazing = this.material({
      color: '#c6ecff',
      emissive: '#7aaacd',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.36,
      roughness: 0.29,
      depthWrite: false,
    });
    let windowLights = 0;
    const windowLight = (
      vertical: boolean,
      line: number,
      along: number,
      height: number,
      width: number,
    ) => {
      if (windowLights >= 10) return;
      const light = new PointLight('#fff3dd', Math.min(12, width * 6), 7, 2);
      light.position.set(vertical ? line : along, height, vertical ? along : line);
      this.scene.add(light);
      windowLights += 1;
    };
    const box = (
      geometry: BoxGeometry,
      material: MeshStandardMaterial,
      x: number,
      y: number,
      z: number,
    ) => {
      this.geometries.add(geometry);
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
    };
    const band = (
      vertical: boolean,
      line: number,
      along: number,
      width: number,
      base: number,
      height: number,
      thickness: number,
      material: MeshStandardMaterial,
    ) => {
      if (width <= 0 || height <= 0 || thickness <= 0) return;
      box(
        new BoxGeometry(vertical ? thickness : width, height, vertical ? width : thickness),
        material,
        vertical ? line : along + width / 2,
        base + height / 2,
        vertical ? along + width / 2 : line,
      );
    };

    for (const room of layout.floor.rooms) {
      const interior = roomCeiling(room, layout.floor);
      const shape = surface(room);
      this.geometries.add(shape);
      const tiled = room.kind === 'bathroom' || room.kind === 'balcony' || room.kind === 'cellar';
      this.scene.add(new Mesh(shape, tiled ? floorTile : floorWood));
      if (!interior) continue;
      const lid = new Mesh(shape, ceiling);
      lid.position.y = interior.height * M;
      this.scene.add(lid);
      for (const panel of roomWalls(room, layout.floor, interior.height, true)) {
        const x = (room.x + panel.x) * M;
        const y = (room.y + panel.y) * M;
        const [line, along] = panel.vertical ? [x, y] : [y, x];
        const width = panel.width * M;
        const height = panel.height * M;
        const base = panel.z * M;
        const wall = room.kind === 'bathroom' ? bathWall : plaster;
        band(
          panel.vertical,
          line,
          along,
          width,
          base,
          height,
          panel.glass ? 0.012 : 0.08,
          panel.glass ? glazing : wall,
        );
        if (panel.glass) {
          windowLight(panel.vertical, line, along + width / 2, base + height / 2, width);
          const frame = 0.035;
          band(panel.vertical, line, along, width, base, frame, 0.12, trim);
          band(panel.vertical, line, along, width, base + height - frame, frame, 0.12, trim);
          band(panel.vertical, line, along, frame, base, height, 0.12, trim);
          band(panel.vertical, line, along + width - frame, frame, base, height, 0.12, trim);
        } else if (panel.z === 0) {
          band(panel.vertical, line, along, width, 0, Math.min(0.075, height), 0.104, trim);
        }
      }
    }

    for (const gate of layout.gates) {
      const across = ((gate.low + gate.high) * M) / 2;
      const along = ((gate.from + gate.to) * M) / 2;
      const width = (gate.to - gate.from) * M;
      const span = Math.max(0.025, (gate.high - gate.low) * M);
      const x = gate.vertical ? across : along;
      const z = gate.vertical ? along : across;
      if (gate.rooms.some((room) => room.kind === 'balcony')) {
        windowLight(gate.vertical, across, along, gate.clearance * M * 0.72, width);
      }
      box(
        new BoxGeometry(gate.vertical ? span : width, 0.035, gate.vertical ? width : span),
        trim,
        x,
        -0.014,
        z,
      );
      if (gate.high - gate.low > 2) {
        const height = gate.clearance * M;
        box(
          new BoxGeometry(gate.vertical ? span : width, 0.035, gate.vertical ? width : span),
          plaster,
          x,
          height + 0.016,
          z,
        );
        for (const edge of [gate.from, gate.to]) {
          const px = gate.vertical ? x : edge * M;
          const pz = gate.vertical ? edge * M : z;
          box(
            new BoxGeometry(gate.vertical ? span : 0.03, height, gate.vertical ? 0.03 : span),
            trim,
            px,
            height / 2,
            pz,
          );
        }
      }
    }
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setZoom(zoom: number): void {
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
  }

  render(pose: TourPose): void {
    // The drawing's depth is world Z; world Y is used only for height.
    this.camera.position.set(pose.x * M, pose.eye * M, pose.y * M);
    this.camera.rotation.set(pose.pitch, Math.PI + pose.yaw, 0, 'YXZ');
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    this.textures.forEach((texture) => texture.dispose());
    this.renderer.dispose();
  }
}
