/**
 * Utilidades de geometría y coordenadas axiales para una red hexagonal
 * con orientación lado plano arriba (flat-top).
 */
export class HexMath {
    static DIRECTIONS = [
        { q: 1, r: 0 },   // 0: derecha
        { q: 1, r: -1 },  // 1: arriba-derecha
        { q: 0, r: -1 },  // 2: arriba-izquierda
        { q: -1, r: 0 },  // 3: izquierda
        { q: -1, r: 1 },  // 4: abajo-izquierda
        { q: 0, r: 1 }    // 5: abajo-derecha
    ];

    static SQRT3 = Math.sqrt(3);

    /** Clave única para guardar coordenadas en Map o Set. */
    static keyOf(q, r) {
        return `${q},${r}`;
    }

    /** Distancia hexagonal entre dos celdas axiales. */
    static distance(a, b) {
        const dq = a.q - b.q;
        const dr = a.r - b.r;
        const ds = (-a.q - a.r) - (-b.q - b.r);
        return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
    }

    /** Devuelve las 6 coordenadas vecinas de (q, r). */
    static getNeighborCoords(q, r) {
        return this.DIRECTIONS.map(dir => ({
            q: q + dir.q,
            r: r + dir.r
        }));
    }

    /** Convierte coordenadas axiales (q, r) a coordenadas del mundo (flat-top). */
    static axialToWorld(q, r, hexRadius) {
        return {
            x: hexRadius * (1.5 * q),
            y: hexRadius * ((this.SQRT3 / 2) * q + this.SQRT3 * r)
        };
    }

    /** Convierte coordenadas del mundo (wx, wy) a las coordenadas axiales enteras más cercanas. */
    static worldToAxial(wx, wy, hexRadius) {
        const q = ((2 / 3) * wx) / hexRadius;
        const r = ((-1 / 3) * wx + (this.SQRT3 / 3) * wy) / hexRadius;
        return this.axialRound(q, r);
    }

    /** Redondea coordenadas axiales fraccionarias al hexágono válido más cercano. */
    static axialRound(q, r) {
        const s = -q - r;
        let rq = Math.round(q);
        let rr = Math.round(r);
        let rs = Math.round(s);

        const qDiff = Math.abs(rq - q);
        const rDiff = Math.abs(rr - r);
        const sDiff = Math.abs(rs - s);

        if (qDiff > rDiff && qDiff > sDiff) {
            rq = -rr - rs;
        } else if (rDiff > sDiff) {
            rr = -rq - rs;
        }

        return { q: rq, r: rr };
    }

    /** Devuelve la posición de uno de los 6 vértices (0..5) del hexágono flat-top. */
    static getCorner(centerX, centerY, radius, index) {
        const angleRad = (Math.PI / 180) * (60 * index);
        return {
            x: centerX + radius * Math.cos(angleRad),
            y: centerY + radius * Math.sin(angleRad)
        };
    }

    /**
     * Calcula los grupos (componentes conexas) de celdas contiguas que pertenecen
     * al mismo propietario. Útil para pintar territorios continuos.
     */
    static findClusters(board, getNeighborsFn) {
        const visited = new Set();
        const clusters = [];

        for (const cell of board) {
            if (cell.ownerId === null || cell.ownerId === undefined) continue;

            const k = this.keyOf(cell.q, cell.r);
            if (visited.has(k)) continue;

            const ownerId = cell.ownerId;
            const queue = [cell];
            const hexes = [];
            visited.add(k);

            while (queue.length > 0) {
                const current = queue.shift();
                hexes.push(current);

                for (const neighbor of getNeighborsFn(current)) {
                    const nk = this.keyOf(neighbor.q, neighbor.r);
                    if (!visited.has(nk) && neighbor.ownerId === ownerId) {
                        visited.add(nk);
                        queue.push(neighbor);
                    }
                }
            }

            clusters.push({ ownerId, hexes });
        }

        return clusters;
    }
}