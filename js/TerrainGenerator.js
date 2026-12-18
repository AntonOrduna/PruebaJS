export const TERRAIN_TYPES = Object.freeze({
    LAND: 'land',
    WATER: 'water'
});

/**
 * Genera patrones aleatorios de tierra y agua con forma de continentes
 * sobre un tablero hexagonal en coordenadas axiales (q, r).
 */
export class TerrainGenerator {
    constructor({
                    seed = Date.now(),
                    landRatio = 0.62,
                    continentCount = 2,
                    scale = 2.6,
                    detailWeight = 0.28
                } = {}) {
        this.seed = seed >>> 0;
        this.landRatio = Math.min(0.9, Math.max(0.1, landRatio));
        this.continentCount = Math.max(1, continentCount);
        this.scale = scale;
        this.detailWeight = detailWeight;
    }

    static createRng(seed) {
        let state = seed >>> 0;
        return () => {
            state = (state + 0x6d2b79f5) >>> 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    static hash2D(x, y, seed) {
        let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
        h = (h ^ (h >>> 13)) >>> 0;
        h = Math.imul(h, 1274126177) >>> 0;
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    static smoothstep(t) {
        return t * t * (3 - 2 * t);
    }

    /** Ruido de valor 2D interpolado para formar masas continentales. */
    static valueNoise2D(x, y, seed) {
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = this.smoothstep(x - x0);
        const fy = this.smoothstep(y - y0);

        const n00 = this.hash2D(x0, y0, seed);
        const n10 = this.hash2D(x0 + 1, y0, seed);
        const n01 = this.hash2D(x0, y0 + 1, seed);
        const n11 = this.hash2D(x0 + 1, y0 + 1, seed);

        const nx0 = n00 + (n10 - n00) * fx;
        const nx1 = n01 + (n11 - n01) * fx;
        return nx0 + (nx1 - nx0) * fy;
    }

    /**
     * Asigna `terrain` ('land' | 'water') y `elevation` (0..1) a cada celda del tablero.
     */
    applyToBoard(board, radius, seed = this.seed) {
        const activeSeed = seed >>> 0;
        const rng = TerrainGenerator.createRng(activeSeed);
        const safeRadius = Math.max(1, radius);

        // Núcleos continentales distribuidos para favorecer 1..N masas de tierra
        const centers = [];
        for (let i = 0; i < this.continentCount; i++) {
            const angle = (Math.PI * 2 * i) / this.continentCount + (rng() - 0.5) * 0.9;
            const dist = safeRadius * (0.25 + rng() * 0.45);
            centers.push({
                q: Math.cos(angle) * dist,
                r: Math.sin(angle) * dist,
                strength: 0.14 + rng() * 0.14
            });
        }

        const scored = board.map(cell => {
            const nx = (cell.q / safeRadius) * this.scale + 10;
            const ny = (cell.r / safeRadius) * this.scale + 10;

            const macro = TerrainGenerator.valueNoise2D(nx, ny, activeSeed);
            const detail = TerrainGenerator.valueNoise2D(nx * 2.2, ny * 2.2, activeSeed ^ 0x9e3779b9);

            let blobBoost = 0;
            for (const c of centers) {
                const dq = cell.q - c.q;
                const dr = cell.r - c.r;
                const d = Math.sqrt(dq * dq + dr * dr);
                blobBoost += c.strength * Math.exp(-(d * d) / (safeRadius * 1.45));
            }

            const elevation = macro * (1 - this.detailWeight) + detail * this.detailWeight + blobBoost;
            return { cell, elevation };
        });

        // Ajuste por cuantiles para respetar aproximadamente `landRatio`
        const sorted = [...scored].sort((a, b) => a.elevation - b.elevation);
        const waterCount = Math.round(sorted.length * (1 - this.landRatio));
        const threshold = waterCount <= 0
            ? -Infinity
            : waterCount >= sorted.length
                ? Infinity
                : sorted[waterCount - 1].elevation;

        for (const { cell, elevation } of scored) {
            cell.elevation = elevation;
            cell.terrain = elevation > threshold ? TERRAIN_TYPES.LAND : TERRAIN_TYPES.WATER;
        }

        return board;
    }
}