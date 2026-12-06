// Merges many small meshes into one mesh per material, so a scene made of
// lots of simple shapes costs only a handful of draw calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class Batch {
  constructor() {
    this.groups = new Map();
  }

  /** Takes every mesh under `object` (with its world transform) into the batch. */
  absorb(object) {
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(geo.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
      }
      const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
      if (!this.groups.has(key)) {
        this.groups.set(key, { material: o.material, cast: o.castShadow, receive: o.receiveShadow, list: [] });
      }
      this.groups.get(key).list.push(geo);
    });
    return this;
  }

  /** Creates the merged meshes and adds them to `parent`. */
  build(parent) {
    const meshes = [];
    for (const group of this.groups.values()) {
      const merged = mergeGeometries(group.list, false);
      for (const geo of group.list) geo.dispose();
      const mesh = new THREE.Mesh(merged, group.material);
      mesh.castShadow = group.cast;
      mesh.receiveShadow = group.receive;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}
