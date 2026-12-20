// Directions on the globe and in the sky as three.js vectors.
import * as THREE from 'three';
import { D2R } from './math.js';

// Earth-fixed lat/lon -> direction in the earth mesh's local frame
export const llv = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R) * r, Math.sin(lat * D2R) * r, -Math.cos(lat * D2R) * Math.sin(lon * D2R) * r);
// equatorial (RA/Dec) -> world (world = Earth-centred inertial frame, y = celestial north)
export const radec = (ra, dec, r = 1) => new THREE.Vector3(Math.cos(dec) * Math.cos(ra) * r, Math.sin(dec) * r, -Math.cos(dec) * Math.sin(ra) * r);
