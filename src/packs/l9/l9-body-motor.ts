import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import type { Vector3 } from 'three';
import { QUANTITY, heat } from '@kit';
import type { Context } from '@kit';

const COILS = 6, MAGNETS = 8;
/** Turns of the rotor for each turn of the joint, so that small knee movements can be seen. */
const GEAR = 9;

/** A brushless motor cut open and drawn large: magnets on the rotor, three pairs of coils around it. It faces -y. */
export class BigMotor {
  readonly group: Group;
  private readonly rotor = new Group();
  private readonly coils: MeshStandardMaterial[] = [];
  private readonly shell = new MeshStandardMaterial({ color: 0x59626e, roughness: 0.5 });

  constructor(viz: Context<{}>['viz'], radius = 0.17) {
    const group = this.group = viz.add(new Group());
    group.add(new Mesh(new TorusGeometry(radius, 0.16 * radius, 12, 48).rotateX(Math.PI / 2), this.shell));
    const coil = new BoxGeometry(0.42 * radius, 0.3 * radius, 0.26 * radius);
    for (let i = 0; i < COILS; i++) {
      const material = new MeshStandardMaterial({ roughness: 0.5 }), mesh = new Mesh(coil, material), a = (i / COILS) * 2 * Math.PI;
      mesh.position.set(0.74 * radius * Math.sin(a), 0, 0.74 * radius * Math.cos(a));
      mesh.rotation.y = a;
      this.coils.push(material);
      group.add(mesh);
    }
    this.rotor.add(new Mesh(new CylinderGeometry(0.42 * radius, 0.42 * radius, 0.24 * radius, 32), new MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.4 })));
    const magnet = new BoxGeometry(0.3 * radius, 0.3 * radius, 0.12 * radius);
    const north = new MeshStandardMaterial({ color: 0xe58a9b }), south = new MeshStandardMaterial({ color: 0x8fb8de });
    for (let i = 0; i < MAGNETS; i++) {
      const mesh = new Mesh(magnet, i % 2 ? north : south), a = (i / MAGNETS) * 2 * Math.PI;
      mesh.position.set(0.46 * radius * Math.sin(a), 0, 0.46 * radius * Math.cos(a));
      mesh.rotation.y = a;
      this.rotor.add(mesh);
    }
    group.add(this.rotor);
  }

  /** `angle` of the joint in radians, `load` 0 to 1, `warmth` 0 cool to 1 burnt. */
  update(at: Vector3, angle: number, load: number, warmth: number): void {
    this.group.position.copy(at);
    this.rotor.rotation.y = GEAR * angle;
    const field = (MAGNETS / 2) * GEAR * angle + Math.PI / 2; // the electronics keep the field a quarter turn ahead
    for (let i = 0; i < COILS; i++) {
      const m = this.coils[i], on = Math.abs(Math.cos(field - (i * 2 * Math.PI) / 3));
      m.color.setHex(heat(warmth));
      m.emissive.setHex(warmth > 0.75 ? QUANTITY.danger : QUANTITY.electric);
      m.emissiveIntensity = Math.min(0.9, 1.6 * load * on);
    }
    this.shell.color.setHex(warmth > 0.75 ? QUANTITY.danger : 0x59626e);
  }
}
