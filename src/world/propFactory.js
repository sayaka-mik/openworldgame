import * as THREE from 'three';
import { getPalette } from '../config/palettes.js';
import { getProceduralTextures } from '../engine/proceduralTextures.js';

const _sharedFlatMatCache = new Map();

// Step 14: Shared night-reactive emissive materials for village windows, streetlamps & forge hearth
const _nightWindowMat = new THREE.MeshStandardMaterial({
  color: 0x3b4958,
  emissive: 0xffba52,
  emissiveIntensity: 0.08,
  flatShading: true,
  roughness: 0.45,
});
_nightWindowMat.userData = { shared: true };

const _nightLanternMat = new THREE.MeshStandardMaterial({
  color: 0xffe4a6,
  emissive: 0xffaa3b,
  emissiveIntensity: 0.2,
  flatShading: true,
  roughness: 0.3,
});
_nightLanternMat.userData = { shared: true };

const _forgeEmberMat = new THREE.MeshStandardMaterial({
  color: 0xff7038,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.9,
  flatShading: true,
  roughness: 0.4,
});
_forgeEmberMat.userData = { shared: true };

/**
 * Shared Flat-Shaded Material Factory with lightweight procedural CanvasTexture grain
 * (stone / wood auto-applied by palette hue/surface, cached so chunks share Material instances!).
 */
function flatMat(color, extra = {}) {
  const hasExtra = Object.keys(extra).length > 0;
  const tex = getProceduralTextures();
  const isWood =
    color === 0x5d4c3e ||
    color === 0x7a644e ||
    color === 0x6f533b ||
    color === 0x7c5547 ||
    color === 0x5a4636 ||
    color === 0xb8a484;
  const isStone =
    color === 0x9ca3a8 ||
    color === 0x777e84 ||
    color === 0x565c62 ||
    color === 0x8d959c ||
    color === 0x7a6f62;

  const surfaceKey = isWood ? 'wood' : isStone ? 'stone' : 'plain';
  if (!hasExtra) {
    const cacheKey = `${color}:${surfaceKey}`;
    if (_sharedFlatMatCache.has(cacheKey)) {
      return _sharedFlatMatCache.get(cacheKey);
    }
    const mat = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: 0.88,
      metalness: 0.04,
      ...(isWood ? { map: tex.wood.map, bumpMap: tex.wood.bumpMap, bumpScale: 0.1 } : {}),
      ...(isStone ? { map: tex.stone.map, bumpMap: tex.stone.bumpMap, bumpScale: 0.14 } : {}),
    });
    mat.userData = { shared: true };
    _sharedFlatMatCache.set(cacheKey, mat);
    return mat;
  }

  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.88,
    metalness: 0.04,
    ...(isWood ? { map: tex.wood.map, bumpMap: tex.wood.bumpMap, bumpScale: 0.1 } : {}),
    ...(isStone ? { map: tex.stone.map, bumpMap: tex.stone.bumpMap, bumpScale: 0.14 } : {}),
    ...extra,
  });
}

/**
 * Merges an array of positioned/rotated BufferGeometries into ONE single BufferGeometry
 * to dramatically reduce WebGL draw calls (e.g. 60 bridge planks -> 1 draw call).
 */
function mergeGeometries(parts) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  for (let p = 0; p < parts.length; p++) {
    const { geom, matrix } = parts[p];
    const nonIdx = geom.index ? geom.toNonIndexed() : geom;
    const posAttr = nonIdx.attributes.position;
    const normAttr = nonIdx.attributes.normal;
    const uvAttr = nonIdx.attributes.uv;
    normalMat.getNormalMatrix(matrix);

    for (let i = 0; i < posAttr.count; i++) {
      tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
      positions.push(tmpPos.x, tmpPos.y, tmpPos.z);
      if (normAttr) {
        tmpNorm.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
        normals.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
      }
      if (uvAttr) {
        uvs.push(uvAttr.getX(i), uvAttr.getY(i));
      } else {
        uvs.push(tmpPos.x * 0.25, tmpPos.y * 0.25);
      }
    }
    if (nonIdx !== geom) nonIdx.dispose();
    geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length === positions.length) {
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  } else {
    merged.computeVertexNormals();
  }
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

/**
 * Handcrafted Primitive Prop, Landmark & Bridge Factory.
 * Strictly zero external models/textures and zero Math.random().
 */
export class PropFactory {
  /**
   * Step 14: Updates shared village window, streetlamp & forge glow in O(1) for Day/Night transitions.
   */
  setNightGlow(nightFactor = 0) {
    const f = Math.max(0, Math.min(1, nightFactor));
    _nightWindowMat.emissiveIntensity = 0.06 + f * 1.45;
    _nightWindowMat.color.setHex(f > 0.35 ? 0xffe09c : 0x3f4e5e);
    _nightLanternMat.emissiveIntensity = 0.16 + f * 1.85;
    _forgeEmberMat.emissiveIntensity = 0.85 + f * 1.15;
  }

  buildVistaProxyForLandmark(lm, terrain, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const y = terrain.getGroundHeight(lm.x, lm.z);
    const s = lm.scale || 1;
    const g = new THREE.Group();
    g.position.set(lm.x, y, lm.z);
    g.userData.worldX = lm.x;
    g.userData.worldY = y;
    g.userData.worldZ = lm.z;
    g.userData.isSkyBeacon = lm.type === 'sky_light_pillar';

    if (lm.type === 'sky_light_pillar') {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4 * s, 2.3 * s, 145, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          fog: false,
          depthWrite: false,
        })
      );
      beam.position.y = 72;
      g.add(beam);
      return g;
    }

    if (lm.type === 'windmill') {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5 * s, 2.8 * s, 16 * s, 7),
        flatMat(palette.stoneLight)
      );
      tower.position.y = 8 * s;
      g.add(tower);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.3 * s, 3.6 * s, 7),
        flatMat(0x7c5547)
      );
      roof.position.y = 17.5 * s;
      g.add(roof);
      return g;
    }

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(3.2 * s, 18 * s, 6),
      flatMat(palette.stoneMid)
    );
    spire.position.y = 9 * s;
    g.add(spire);
    return g;
  }

  buildBridge(bridge, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const g = new THREE.Group();
    g.position.set(bridge.x, 0, bridge.z);
    g.rotation.y = bridge.yaw || 0;

    const woodMid = flatMat(palette.woodMid);
    const woodDark = flatMat(palette.woodDark);
    const stoneMat = flatMat(palette.stoneMid);

    const len = bridge.length;
    const w = bridge.width;
    const deckBase = (bridge.deckY ?? 2.3) - 1.15;
    const segments = 12;
    const segLen = len / segments;

    const plankParts = [];
    const railParts = [];
    const pierParts = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < segments; i++) {
      const zMid = -len * 0.5 + (i + 0.5) * segLen;
      const u = Math.min(1, Math.abs(zMid) / (len * 0.5));
      const yDeck = deckBase + Math.cos(u * Math.PI * 0.5) * 1.45;
      const zNext = zMid + segLen * 0.5;
      const zPrev = zMid - segLen * 0.5;
      const yNext = deckBase + Math.cos(Math.min(1, Math.abs(zNext) / (len * 0.5)) * Math.PI * 0.5) * 1.45;
      const yPrev = deckBase + Math.cos(Math.min(1, Math.abs(zPrev) / (len * 0.5)) * Math.PI * 0.5) * 1.45;
      const pitch = -Math.atan2(yNext - yPrev, segLen);

      dummy.position.set(0, yDeck - 0.18, zMid);
      dummy.rotation.set(pitch, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      plankParts.push({ geom: new THREE.BoxGeometry(w, 0.36, segLen + 0.25), matrix: dummy.matrix.clone() });

      if (i % 2 === 0 || i === segments - 1) {
        for (const side of [-1, 1]) {
          dummy.position.set(side * (w * 0.5 - 0.22), yDeck + 0.62, zMid);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          railParts.push({ geom: new THREE.BoxGeometry(0.26, 1.35, 0.26), matrix: dummy.matrix.clone() });
        }
      }

      for (const side of [-1, 1]) {
        dummy.position.set(side * (w * 0.5 - 0.22), yDeck + 1.15, zMid);
        dummy.rotation.set(pitch, 0, 0);
        dummy.updateMatrix();
        railParts.push({ geom: new THREE.BoxGeometry(0.18, 0.16, segLen + 0.2), matrix: dummy.matrix.clone() });
      }
    }

    for (const pierZ of [-len * 0.32, 0, len * 0.32]) {
      for (const side of [-1, 1]) {
        dummy.position.set(side * (w * 0.42), deckBase - 1.8, pierZ);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pierParts.push({ geom: new THREE.CylinderGeometry(0.45, 0.62, 5.2, 6), matrix: dummy.matrix.clone() });
      }
    }

    // 3 merged meshes instead of 60+ individual draw calls!
    const plankMesh = new THREE.Mesh(mergeGeometries(plankParts), woodMid);
    plankMesh.receiveShadow = true;
    const railMesh = new THREE.Mesh(mergeGeometries(railParts), woodDark);
    const pierMesh = new THREE.Mesh(mergeGeometries(pierParts), stoneMat);
    g.add(plankMesh, railMesh, pierMesh);

    const yaw = bridge.yaw || 0;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const sideOffset = w * 0.5 + 0.15;
    const colliders = [-1, 1].map((side) => {
      const lx = side * sideOffset;
      return {
        type: 'box',
        x: bridge.x + lx * cos,
        z: bridge.z - lx * sin,
        halfW: 0.32,
        halfD: len * 0.48,
        yaw,
      };
    });

    return { mesh: g, colliders };
  }

  buildLandmark(lm, y, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const s = lm.scale || 1;
    const yaw = lm.yaw || 0;

    if (lm.type === 'windmill') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const stoneMat = flatMat(palette.stoneLight);
      const baseMat = flatMat(palette.stoneMid);
      const roofMat = flatMat(0x7c5446);
      const woodMat = flatMat(palette.woodDark);
      const sailMat = flatMat(0xdcd6c4);

      const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.5 * s, 4.1 * s, 2.2 * s, 8), baseMat);
      foundation.position.y = 0.9 * s;
      foundation.castShadow = true;
      foundation.receiveShadow = true;
      g.add(foundation);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9 * s, 3.2 * s, 12.8 * s, 8), stoneMat);
      tower.position.y = 8.0 * s;
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.7 * s, 3.6 * s, 8), roofMat);
      cap.position.y = 16.0 * s;
      cap.castShadow = true;
      g.add(cap);

      // Rotating 4-blade Windmill Hub
      const rotorHub = new THREE.Group();
      rotorHub.position.set(0, 13.6 * s, 2.25 * s);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 1.4 * s, 6), woodMat);
      axle.rotation.x = Math.PI / 2;
      rotorHub.add(axle);

      for (let i = 0; i < 4; i++) {
        const armGroup = new THREE.Group();
        armGroup.rotation.z = (i * Math.PI) / 2;

        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 7.2 * s, 0.2 * s), woodMat);
        spar.position.y = 3.6 * s;
        spar.castShadow = true;
        armGroup.add(spar);

        const sail = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 5.4 * s, 0.08 * s), sailMat);
        sail.position.set(0.85 * s, 4.3 * s, 0.06 * s);
        sail.castShadow = true;
        armGroup.add(sail);

        rotorHub.add(armGroup);
      }
      g.add(rotorHub);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 3.8 * s }],
        animate: (time) => {
          rotorHub.rotation.z = -time * 0.55;
        },
      };
    }

    if (lm.type === 'cottage') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const wallMat = flatMat(0xc7c2b4);
      const trimMat = flatMat(palette.woodDark);
      const roofMat = flatMat(0x6c5147);

      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2 * s, 3.4 * s, 4.2 * s), wallMat);
      body.position.y = 1.6 * s;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1 * s, 2.7 * s, 4), roofMat);
      roof.position.y = 4.6 * s;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.15, 1, 0.92);
      roof.castShadow = true;
      g.add(roof);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.05 * s, 1.9 * s, 0.16 * s), trimMat);
      door.position.set(0, 0.95 * s, 2.12 * s);
      g.add(door);

      // Merged warm night-glowing windows (1 draw call for all 4 cottage windows!)
      const winParts = [];
      const dObj = new THREE.Object3D();
      const winSpecs = [
        [-1.55 * s, 1.8 * s, 2.12 * s, 0.85 * s, 0.85 * s, 0.12 * s],
        [1.55 * s, 1.8 * s, 2.12 * s, 0.85 * s, 0.85 * s, 0.12 * s],
        [-2.62 * s, 1.8 * s, 0, 0.12 * s, 0.85 * s, 0.95 * s],
        [2.62 * s, 1.8 * s, 0, 0.12 * s, 0.85 * s, 0.95 * s],
      ];
      for (const [wx, wy, wz, sw, sh, sd] of winSpecs) {
        dObj.position.set(wx, wy, wz);
        dObj.rotation.set(0, 0, 0);
        dObj.scale.set(1, 1, 1);
        dObj.updateMatrix();
        winParts.push({ geom: new THREE.BoxGeometry(sw, sh, sd), matrix: dObj.matrix.clone() });
      }
      g.add(new THREE.Mesh(mergeGeometries(winParts), _nightWindowMat));

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 2.7 * s, halfD: 2.2 * s, yaw }],
      };
    }

    if (lm.type === 'inn') {
      // Step 14: 2-Story River Lantern Inn with porch awning & night-glowing windows
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const wallMat = flatMat(0xd6ceb9);
      const stoneMat = flatMat(palette.stoneMid);
      const woodDark = flatMat(palette.woodDark);
      const roofMat = flatMat(0x7c463d);

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(9.6 * s, 1.1 * s, 7.0 * s), stoneMat);
      foundation.position.y = 0.45 * s;
      foundation.receiveShadow = true;
      g.add(foundation);

      const hull = new THREE.Mesh(new THREE.BoxGeometry(9.2 * s, 5.4 * s, 6.4 * s), wallMat);
      hull.position.y = 3.55 * s;
      hull.castShadow = true;
      hull.receiveShadow = true;
      g.add(hull);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8 * s, 3.4 * s, 4), roofMat);
      roof.position.y = 7.9 * s;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.22, 1.0, 0.88);
      roof.castShadow = true;
      g.add(roof);

      // Merged timber framing, porch columns, awning & hanging inn sign (1 draw call)
      const trimParts = [];
      const dObj = new THREE.Object3D();
      const addTrim = (px, py, pz, bw, bh, bd, rx = 0) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(rx, 0, 0);
        dObj.scale.set(1, 1, 1);
        dObj.updateMatrix();
        trimParts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addTrim(0, 3.4, 3.24, 9.35, 0.24, 0.14); // mid beam
      addTrim(0, 1.65, 3.26, 1.4, 2.5, 0.18);  // main door
      addTrim(0, 3.35, 4.75, 8.6, 0.24, 3.2, 0.16); // cozy front porch awning (covers inn bed!)
      addTrim(-3.8, 1.7, 6.0, 0.28, 3.4, 0.28); // left porch post
      addTrim(3.8, 1.7, 6.0, 0.28, 3.4, 0.28);  // right porch post
      addTrim(2.4, 4.2, 4.1, 0.18, 0.18, 1.6);  // sign bracket
      addTrim(2.4, 3.55, 4.65, 0.14, 0.95, 1.05); // hanging inn sign
      g.add(new THREE.Mesh(mergeGeometries(trimParts), woodDark));

      // Merged glowing inn windows (ground + upper floor)
      const winParts = [];
      const winCoords = [
        [-2.7, 2.1, 3.24, 1.25, 1.1],
        [2.7, 2.1, 3.24, 1.25, 1.1],
        [-2.8, 4.75, 3.24, 1.15, 1.05],
        [0, 4.75, 3.24, 1.15, 1.05],
        [2.8, 4.75, 3.24, 1.15, 1.05],
      ];
      for (const [wx, wy, wz, ww, wh] of winCoords) {
        dObj.position.set(wx * s, wy * s, wz * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        winParts.push({ geom: new THREE.BoxGeometry(ww * s, wh * s, 0.14 * s), matrix: dObj.matrix.clone() });
      }
      g.add(new THREE.Mesh(mergeGeometries(winParts), _nightWindowMat));

      // Porch lantern orb
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * s, 0), _nightLanternMat);
      lantern.position.set(2.4 * s, 2.88 * s, 4.65 * s);
      g.add(lantern);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 4.8 * s, halfD: 3.5 * s, yaw }],
      };
    }

    if (lm.type === 'blacksmith') {
      // Step 14: Open-front Blacksmith Forge with stone chimney, glowing hearth & anvil
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const stoneMat = flatMat(palette.stoneMid);
      const darkStone = flatMat(palette.stoneDark);
      const woodDark = flatMat(palette.woodDark);
      const roofMat = flatMat(0x524541);
      const ironMat = flatMat(0x4c545e, { metalness: 0.45, roughness: 0.45 });

      // Stone forge wall & tall chimney (merged -> 1 draw call)
      const stoneParts = [];
      const dObj = new THREE.Object3D();
      const addStone = (px, py, pz, bw, bh, bd) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        stoneParts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addStone(0, 1.8, -1.6, 7.6, 3.8, 2.4);   // back stone wall
      addStone(-1.8, 4.2, -1.6, 2.2, 5.4, 2.1); // chimney stack
      addStone(-1.8, 0.9, 0.2, 2.0, 1.8, 1.6);  // hearth base
      const stoneMesh = new THREE.Mesh(mergeGeometries(stoneParts), stoneMat);
      stoneMesh.castShadow = true;
      stoneMesh.receiveShadow = true;
      g.add(stoneMesh);

      // Glowing forge coals
      const embers = new THREE.Mesh(new THREE.BoxGeometry(1.3 * s, 0.55 * s, 0.95 * s), _forgeEmberMat);
      embers.position.set(-1.8 * s, 1.9 * s, 0.35 * s);
      g.add(embers);

      // Sloped timber workshop roof & posts (merged)
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.4 * s, 0.34 * s, 6.4 * s), roofMat);
      roof.position.set(0, 4.15 * s, 0.65 * s);
      roof.rotation.x = 0.18;
      roof.castShadow = true;
      g.add(roof);

      const postParts = [];
      for (const px of [-3.6, 3.6]) {
        dObj.position.set(px * s, 1.9 * s, 3.2 * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        postParts.push({ geom: new THREE.BoxGeometry(0.32 * s, 3.8 * s, 0.32 * s), matrix: dObj.matrix.clone() });
      }
      g.add(new THREE.Mesh(mergeGeometries(postParts), woodDark));

      // Anvil on stump
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.48 * s, 0.72 * s, 6), woodDark);
      stump.position.set(1.4 * s, 0.36 * s, 1.45 * s);
      g.add(stump);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.95 * s, 0.42 * s, 0.48 * s), ironMat);
      anvil.position.set(1.4 * s, 0.9 * s, 1.45 * s);
      g.add(anvil);

      const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(2.5 * s, 0.32 * s, 2.4 * s), darkStone);
      chimneyCap.position.set(-1.8 * s, 6.95 * s, -1.6 * s);
      g.add(chimneyCap);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 3.9 * s, halfD: 2.6 * s, yaw }],
      };
    }

    if (lm.type === 'sky_light_pillar') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);

      const stoneMat = flatMat(palette.pillarStone);
      const darkStoneMat = flatMat(palette.stoneDark);

      const base1 = new THREE.Mesh(new THREE.CylinderGeometry(5.2 * s, 6.0 * s, 1.0 * s, 8), darkStoneMat);
      base1.position.y = 0.35 * s;
      base1.receiveShadow = true;
      base1.castShadow = true;
      g.add(base1);

      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(3.5 * s, 4.1 * s, 0.9 * s, 8), stoneMat);
      base2.position.y = 1.2 * s;
      base2.receiveShadow = true;
      base2.castShadow = true;
      g.add(base2);

      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.85 * s, 7.6 * s, 5), stoneMat);
        pylon.position.set(Math.cos(a) * 3.8 * s, 4.1 * s, Math.sin(a) * 3.8 * s);
        pylon.rotation.z = Math.cos(a) * 0.14;
        pylon.rotation.x = -Math.sin(a) * 0.14;
        pylon.castShadow = true;
        g.add(pylon);
      }

      const crystalMat = flatMat(palette.pillarGlow, {
        emissive: palette.pillarGlow,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15 * s, 0), crystalMat);
      crystal.scale.set(0.85, 1.85, 0.85);
      crystal.position.y = 5.4 * s;
      g.add(crystal);

      const outerBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15 * s, 2.0 * s, 125, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          fog: false,
        })
      );
      outerBeam.position.y = 63;
      g.add(outerBeam);

      const innerBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36 * s, 0.65 * s, 125, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xe6fbff,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          depthWrite: false,
          fog: false,
        })
      );
      innerBeam.position.y = 63;
      g.add(innerBeam);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(2.3 * s, 0.12 * s, 6, 16),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.65,
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 5.4 * s;
      g.add(halo);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 4.5 * s }],
        animate: (time) => {
          crystal.rotation.y = time * 0.85;
          crystal.position.y = 5.4 * s + Math.sin(time * 2.0) * 0.35;
          halo.rotation.z = -time * 0.6;
          halo.position.y = 5.4 * s + Math.sin(time * 2.0) * 0.35;
          outerBeam.material.opacity = 0.2 + Math.sin(time * 1.6) * 0.04;
        },
      };
    }

    if (lm.type === 'ruin_arch' || lm.type === 'west_gate') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const isGrand = lm.type === 'west_gate';
      const span = (isGrand ? 4.8 : 3.9) * s;
      const height = (isGrand ? 8.2 : 6.2) * s;
      const colR = (isGrand ? 0.95 : 0.72) * s;

      const stoneMat = flatMat(palette.stoneLight);
      const darkMat = flatMat(palette.stoneMid);

      const leftCol = new THREE.Mesh(new THREE.BoxGeometry(colR * 2, height, colR * 2), stoneMat);
      leftCol.position.set(-span, height * 0.5 - 0.3, 0);
      leftCol.castShadow = true;
      leftCol.receiveShadow = true;
      g.add(leftCol);

      const rightCol = new THREE.Mesh(new THREE.BoxGeometry(colR * 2, height, colR * 2), stoneMat);
      rightCol.position.set(span, height * 0.5 - 0.3, 0);
      rightCol.castShadow = true;
      rightCol.receiveShadow = true;
      g.add(rightCol);

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(span * 2 + colR * 2.8, 1.35 * s, colR * 2.2),
        darkMat
      );
      lintel.position.set(0, height + 0.25 * s, 0);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      g.add(lintel);

      if (isGrand) {
        const crest = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75 * s, 0),
          flatMat(palette.pillarGlow, {
            emissive: palette.pillarGlow,
            emissiveIntensity: 0.35,
          })
        );
        crest.position.set(0, height + 1.55 * s, 0);
        g.add(crest);
      }

      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const colPositions = [
        { x: lm.x + -span * cos, z: lm.z - -span * sin, radius: colR * 1.15 },
        { x: lm.x + span * cos, z: lm.z - span * sin, radius: colR * 1.15 },
      ];

      return {
        mesh: g,
        colliders: colPositions.map((p) => ({ type: 'circle', x: p.x, z: p.z, radius: p.radius })),
      };
    }

    if (lm.type === 'camp_watchtower') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const woodDark = flatMat(palette.woodDark);
      const woodMid = flatMat(palette.woodMid);
      const clothMat = flatMat(0xa65e46);

      const postOffsets = [
        [-1.3, -1.3],
        [1.3, -1.3],
        [-1.3, 1.3],
        [1.3, 1.3],
      ];
      for (const [px, pz] of postOffsets) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.24 * s, 7.6 * s, 6), woodDark);
        post.position.set(px * s, 3.6 * s, pz * s);
        post.castShadow = true;
        g.add(post);
      }

      const platform = new THREE.Mesh(new THREE.BoxGeometry(3.4 * s, 0.35 * s, 3.4 * s), woodMid);
      platform.position.y = 5.4 * s;
      platform.castShadow = true;
      platform.receiveShadow = true;
      g.add(platform);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8 * s, 2.0 * s, 4), clothMat);
      roof.position.y = 8.4 * s;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 2.4 * s, 0.85 * s), clothMat);
      banner.position.set(-1.7 * s, 4.1 * s, 0);
      g.add(banner);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 1.55 * s, halfD: 1.55 * s, yaw }],
      };
    }

    if (lm.type === 'spring_monolith') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      const stoneMat = flatMat(palette.stoneLight);
      const mossMat = flatMat(palette.foliageMid);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * s, 2.6 * s, 1.6 * s, 7), stoneMat);
      plinth.position.y = 0.7 * s;
      g.add(plinth);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * s, 1.15 * s, 4.4 * s, 6), stoneMat);
      spire.position.y = 3.2 * s;
      spire.rotation.z = 0.08;
      spire.castShadow = true;
      g.add(spire);

      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * s, 0), mossMat);
      cap.position.set(0.3 * s, 1.6 * s, 0.5 * s);
      g.add(cap);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 2.3 * s }],
      };
    }

    return {};
  }

  buildProp(prop, y, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const s = prop.scale || 1;
    const yaw = prop.yaw || 0;

    if (prop.type === 'pillar') {
      const h = (prop.height || 4.2) * s;
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const mat = flatMat(palette.stoneLight);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5 * s, 0.55 * s, 1.5 * s), flatMat(palette.stoneMid));
      base.position.y = 0.2 * s;
      g.add(base);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48 * s, 0.56 * s, h, 7), mat);
      shaft.position.y = h * 0.5 + 0.2 * s;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      g.add(shaft);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.78 * s }],
      };
    }

    if (prop.type === 'palisade') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const woodMat = flatMat(palette.woodMid);
      const darkWood = flatMat(palette.woodDark);
      const stakeParts = [];
      const dummy = new THREE.Object3D();
      for (let i = -2; i <= 2; i++) {
        const stakeH = (2.1 + (Math.abs(i) % 2) * 0.28) * s;
        dummy.position.set(i * 0.62 * s, stakeH * 0.5 - 0.15, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stakeParts.push({ geom: new THREE.ConeGeometry(0.24 * s, stakeH, 5), matrix: dummy.matrix.clone() });
      }
      g.add(new THREE.Mesh(mergeGeometries(stakeParts), woodMat));
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2 * s, 0.24 * s, 0.22 * s), darkWood);
      rail.position.y = 0.95 * s;
      g.add(rail);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 1.6 * s, halfD: 0.35 * s, yaw }],
      };
    }

    if (prop.type === 'crate') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const box1 = new THREE.Mesh(new THREE.BoxGeometry(1.15 * s, 1.0 * s, 1.15 * s), flatMat(palette.woodMid));
      box1.position.y = 0.45 * s;
      g.add(box1);

      const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.72 * s, 0.8 * s), flatMat(palette.woodDark));
      box2.position.set(0.12 * s, 1.3 * s, -0.08 * s);
      box2.rotation.y = 0.42;
      g.add(box2);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 0.65 * s, halfD: 0.65 * s, yaw }],
      };
    }

    if (prop.type === 'brazier') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * s, 0.55 * s, 1.0 * s, 7), flatMat(palette.stoneDark));
      bowl.position.y = 0.45 * s;
      g.add(bowl);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55 * s, 0),
        flatMat(palette.bonfireEmber, {
          emissive: palette.bonfireEmber,
          emissiveIntensity: 1.35,
        })
      );
      flame.scale.set(0.8, 1.45, 0.8);
      flame.position.y = 1.35 * s;
      g.add(flame);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.9 * s }],
        animate: (time) => {
          flame.rotation.y = time * 2.4;
          const pulse = 1 + Math.sin(time * 7.5 + prop.x) * 0.14;
          flame.scale.set(0.8 * pulse, 1.45 * pulse, 0.8 * pulse);
        },
      };
    }

    if (prop.type === 'signpost') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.3, 6), flatMat(palette.woodDark));
      post.position.y = 1.1;
      post.castShadow = true;
      g.add(post);

      const dirs = [
        { y: 1.95, rot: 0 },
        { y: 1.68, rot: -Math.PI / 2 },
        { y: 1.42, rot: Math.PI / 2 },
      ];
      for (const d of dirs) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.05), flatMat(palette.woodMid));
        board.position.set(0, d.y, 0);
        board.rotation.y = d.rot;
        board.translateZ(-0.42);
        board.castShadow = true;
        g.add(board);
      }

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.28 }],
      };
    }

    if (prop.type === 'camp_tent') {
      // Lightweight 2-draw-call adventurer canvas A-frame tent (no building bloat)
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = prop.yaw || 0;
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(2.15 * s, 2.35 * s, 4),
        flatMat(0xb8a484)
      );
      canopy.position.y = 1.15 * s;
      canopy.rotation.y = Math.PI / 4;
      canopy.receiveShadow = true;
      g.add(canopy);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 2.6 * s, 5),
        flatMat(palette.woodDark)
      );
      pole.position.y = 1.3 * s;
      g.add(pole);
      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 1.55 * s }],
      };
    }

    if (prop.type === 'cairn') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      const m1 = flatMat(palette.stoneMid);
      const m2 = flatMat(palette.stoneLight);
      const s1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * s, 0), m1);
      s1.scale.set(1.2, 0.65, 1.1);
      s1.position.y = 0.25 * s;
      g.add(s1);
      const s2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * s, 0), m2);
      s2.scale.set(1.1, 0.7, 1.0);
      s2.position.y = 0.72 * s;
      g.add(s2);
      const s3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * s, 0), m1);
      s3.position.y = 1.08 * s;
      g.add(s3);
      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.55 * s }],
      };
    }

    if (prop.type === 'lamp_post') {
      // Step 14: Village Streetlamp that glows warmly at dusk/night via shared _nightLanternMat
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const woodDark = flatMat(palette.woodDark);
      const dObj = new THREE.Object3D();
      const postParts = [];
      const addPart = (px, py, pz, bw, bh, bd) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        postParts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addPart(0, 0.25, 0, 0.52, 0.5, 0.52);   // stone/wood base
      addPart(0, 2.15, 0, 0.2, 4.1, 0.2);     // vertical pole
      addPart(0.55, 4.05, 0, 1.15, 0.16, 0.16); // overhanging arm
      addPart(1.02, 3.85, 0, 0.42, 0.1, 0.42);  // lantern cap
      g.add(new THREE.Mesh(mergeGeometries(postParts), woodDark));

      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 * s, 0), _nightLanternMat);
      bulb.position.set(1.02 * s, 3.56 * s, 0);
      g.add(bulb);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.35 * s }],
      };
    }

    if (prop.type === 'market_stall') {
      // Step 14: Cozy Village Market Stall (merged timber frame + cloth canopy)
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const woodMid = flatMat(palette.woodMid);
      const clothMat = flatMat(0xb85848);
      const dObj = new THREE.Object3D();
      const woodParts = [];
      const addWood = (px, py, pz, bw, bh, bd) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        woodParts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addWood(0, 0.55, 0, 3.4, 1.1, 1.45);    // counter table
      addWood(-1.55, 1.45, -0.6, 0.16, 2.9, 0.16);
      addWood(1.55, 1.45, -0.6, 0.16, 2.9, 0.16);
      addWood(-1.55, 1.32, 0.62, 0.16, 2.6, 0.16);
      addWood(1.55, 1.32, 0.62, 0.16, 2.6, 0.16);
      const woodMesh = new THREE.Mesh(mergeGeometries(woodParts), woodMid);
      woodMesh.receiveShadow = true;
      g.add(woodMesh);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8 * s, 0.18 * s, 2.0 * s), clothMat);
      canopy.position.set(0, 2.82 * s, 0.04 * s);
      canopy.rotation.x = 0.18;
      g.add(canopy);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 1.85 * s, halfD: 0.9 * s, yaw }],
      };
    }

    if (prop.type === 'notice_board') {
      // Step 14: Village Daily Quest Notice Board
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const woodDark = flatMat(palette.woodDark);
      const paperMat = flatMat(0xefe6cc);
      const dObj = new THREE.Object3D();
      const woodParts = [];
      const addWood = (px, py, pz, bw, bh, bd, rx = 0) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(rx, 0, 0);
        dObj.updateMatrix();
        woodParts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addWood(-1.05, 1.35, 0, 0.2, 2.7, 0.2);
      addWood(1.05, 1.35, 0, 0.2, 2.7, 0.2);
      addWood(0, 1.8, 0, 2.1, 1.35, 0.14);
      addWood(0, 2.68, 0, 2.55, 0.22, 0.72, 0.12);
      g.add(new THREE.Mesh(mergeGeometries(woodParts), woodDark));

      const papers = [];
      for (const [px, py] of [
        [-0.55, 1.95],
        [0.05, 1.82],
        [0.58, 1.92],
      ]) {
        dObj.position.set(px * s, py * s, 0.09 * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        papers.push({ geom: new THREE.BoxGeometry(0.42 * s, 0.52 * s, 0.04 * s), matrix: dObj.matrix.clone() });
      }
      g.add(new THREE.Mesh(mergeGeometries(papers), paperMat));

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 1.2 * s, halfD: 0.35 * s, yaw }],
      };
    }

    if (prop.type === 'stone_wall') {
      // Step 14: Low merged village perimeter stone wall
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const stoneMat = flatMat(palette.stoneMid);
      const dObj = new THREE.Object3D();
      const parts = [];
      const addPart = (px, py, pz, bw, bh, bd) => {
        dObj.position.set(px * s, py * s, pz * s);
        dObj.rotation.set(0, 0, 0);
        dObj.updateMatrix();
        parts.push({ geom: new THREE.BoxGeometry(bw * s, bh * s, bd * s), matrix: dObj.matrix.clone() });
      };
      addPart(0, 0.65, 0, 9.6, 1.3, 0.75);
      addPart(-4.8, 0.88, 0, 1.05, 1.75, 1.05);
      addPart(4.8, 0.88, 0, 1.05, 1.75, 1.05);
      const wallMesh = new THREE.Mesh(mergeGeometries(parts), stoneMat);
      wallMesh.receiveShadow = true;
      g.add(wallMesh);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 5.2 * s, halfD: 0.52 * s, yaw }],
      };
    }

    return {};
  }

  /**
   * Step 08: Low-draw-call merged visual anchor props for field monster clusters
   * so packs feel grounded in living camps, ruins, or wild dens (1~3 draw calls per pack, castShadow=false).
   */
  buildClusterAnchor(pack, terrain, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const cx = pack.centerX;
    const cz = pack.centerZ;
    const cy = terrain.getGroundHeight(cx, cz);
    const yaw = pack.anchorYaw || 0;
    const group = new THREE.Group();
    const colliders = [];

    const makeMatrix = (wx, wy, wz, rx, ry, rz, sx, sy, sz) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(wx, wy, wz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz)
      );

    if (pack.anchorType === 'raider_camp') {
      // Raider Camp Anchor: small campfire + 2 wooden barricades & 2 supply crates
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.16, 5, 8), flatMat(palette.stoneDark));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(cx, cy + 0.1, cz);
      group.add(ring);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.75, 5),
        flatMat(palette.bonfireEmber, { emissive: palette.bonfireEmber, emissiveIntensity: 1.1 })
      );
      flame.position.set(cx, cy + 0.42, cz);
      group.add(flame);

      const woodParts = [];
      const offsets = [
        { d: 2.3, a: yaw + 1.4, kind: 'crate' },
        { d: 2.7, a: yaw + 1.9, kind: 'crate' },
        { d: 3.1, a: yaw - 1.3, kind: 'fence' },
        { d: 3.1, a: yaw - 2.1, kind: 'fence' },
      ];
      for (const o of offsets) {
        const px = cx + Math.cos(o.a) * o.d;
        const pz = cz + Math.sin(o.a) * o.d;
        const py = terrain.getGroundHeight(px, pz);
        if (o.kind === 'crate') {
          woodParts.push({
            geom: new THREE.BoxGeometry(0.95, 0.88, 0.95),
            matrix: makeMatrix(px, py + 0.44, pz, 0, o.a, 0, 1, 1, 1),
          });
          colliders.push({ type: 'circle', x: px, z: pz, radius: 0.6 });
        } else {
          woodParts.push({
            geom: new THREE.BoxGeometry(2.1, 1.35, 0.24),
            matrix: makeMatrix(px, py + 0.62, pz, 0, o.a + Math.PI * 0.5, 0, 1, 1, 1),
          });
          colliders.push({ type: 'circle', x: px, z: pz, radius: 0.85 });
        }
      }
      const woodMesh = new THREE.Mesh(mergeGeometries(woodParts), flatMat(palette.woodMid));
      woodMesh.receiveShadow = true;
      group.add(woodMesh);
      return { mesh: group, colliders };
    }

    if (pack.anchorType === 'ruins_site') {
      // Ancient Ruins Anchor: 3 weathered broken stone columns + fallen plinth (1 draw call)
      const stoneParts = [];
      const pillars = [
        { d: 2.4, a: yaw + 0.9, h: 3.4, tilt: 0.08 },
        { d: 2.9, a: yaw + 2.8, h: 2.4, tilt: -0.14 },
        { d: 2.6, a: yaw - 1.5, h: 4.1, tilt: 0.05 },
      ];
      for (const p of pillars) {
        const px = cx + Math.cos(p.a) * p.d;
        const pz = cz + Math.sin(p.a) * p.d;
        const py = terrain.getGroundHeight(px, pz);
        stoneParts.push({
          geom: new THREE.CylinderGeometry(0.42, 0.5, p.h, 6),
          matrix: makeMatrix(px, py + p.h * 0.46, pz, p.tilt, p.a, p.tilt * 0.6, 1, 1, 1),
        });
        stoneParts.push({
          geom: new THREE.BoxGeometry(1.18, 0.34, 1.18),
          matrix: makeMatrix(px, py + 0.16, pz, 0, p.a, 0, 1, 1, 1),
        });
        colliders.push({ type: 'circle', x: px, z: pz, radius: 0.64 });
      }
      stoneParts.push({
        geom: new THREE.BoxGeometry(1.9, 0.42, 1.15),
        matrix: makeMatrix(cx, cy + 0.18, cz, 0.06, yaw + 0.4, -0.05, 1, 1, 1),
      });
      const stoneMesh = new THREE.Mesh(mergeGeometries(stoneParts), flatMat(palette.stoneLight));
      stoneMesh.receiveShadow = true;
      group.add(stoneMesh);
      return { mesh: group, colliders };
    }

    // Wild Den Anchor (waterside / plains_forest): rock cairn cluster + fallen log (2 draw calls)
    const rockParts = [];
    const rocks = [
      { d: 0.8, a: yaw, r: 0.95 },
      { d: 1.7, a: yaw + 2.1, r: 0.72 },
      { d: 1.6, a: yaw - 1.9, r: 0.64 },
    ];
    for (const r of rocks) {
      const rx = cx + Math.cos(r.a) * r.d;
      const rz = cz + Math.sin(r.a) * r.d;
      const ry = terrain.getGroundHeight(rx, rz);
      rockParts.push({
        geom: new THREE.DodecahedronGeometry(r.r, 0),
        matrix: makeMatrix(rx, ry + r.r * 0.42, rz, 0.2, r.a, 0.15, 1.15, 0.75, 1.0),
      });
    }
    colliders.push({ type: 'circle', x: cx, z: cz, radius: 1.15 });
    const rockMesh = new THREE.Mesh(mergeGeometries(rockParts), flatMat(palette.stoneMid));
    rockMesh.receiveShadow = true;
    group.add(rockMesh);

    const lx = cx + Math.cos(yaw + 0.7) * 2.4;
    const lz = cz + Math.sin(yaw + 0.7) * 2.4;
    const ly = terrain.getGroundHeight(lx, lz);
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 3.2, 6),
      flatMat(palette.woodDark)
    );
    log.position.set(lx, ly + 0.24, lz);
    log.rotation.set(Math.PI / 2, 0, yaw + 1.1);
    log.receiveShadow = true;
    group.add(log);

    return { mesh: group, colliders };
  }
}
