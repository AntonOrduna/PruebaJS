import { TerrainGenerator, TERRAIN_TYPES } from './TerrainGenerator.js';
import { CellEntities } from './CellEntities.js';

export class GameEngine {
    static DIRECTIONS = [
        { q: 1, r: 0 },
        { q: 1, r: -1 },
        { q: 0, r: -1 },
        { q: -1, r: 0 },
        { q: -1, r: 1 },
        { q: 0, r: 1 }
    ];

    constructor({ radius = 4, players = [], terrainGenerator = null }) {
        this.radius = radius;
        this.players = players;
        this.terrainGenerator = terrainGenerator ?? new TerrainGenerator();
        this.history = [];
        this.reset();
    }

    static keyOf(q, r) {
        return `${q},${r}`;
    }

    reset({ seed = null } = {}) {
        this.board = [];
        this.boardMap = new Map();

        for (let q = -this.radius; q <= this.radius; q++) {
            const r1 = Math.max(-this.radius, -q - this.radius);
            const r2 = Math.min(this.radius, -q + this.radius);
            for (let r = r1; r <= r2; r++) {
                const cell = {
                    q,
                    r,
                    ownerId: null,
                    isBase: false,
                    terrain: TERRAIN_TYPES.LAND,
                    elevation: 0.5,
                    entities: new CellEntities({ populationLog: 0 })
                };
                this.board.push(cell);
                this.boardMap.set(GameEngine.keyOf(q, r), cell);
            }
        }

        const activeSeed = seed ?? this.terrainGenerator.seed;
        this.terrainGenerator.applyToBoard(this.board, this.radius, activeSeed);

        let attempts = 0;
        while (this.getLandCount() < this.players.length && attempts < 10) {
            attempts += 1;
            this.terrainGenerator.applyToBoard(this.board, this.radius, (activeSeed + attempts * 7919) >>> 0);
        }

        // Población base ambiental en celdas de tierra (ej. 1 -> 10, 2 -> 100)
        for (const cell of this.board) {
            if (cell.terrain === TERRAIN_TYPES.LAND) {
                cell.entities.setPopulationLog(cell.elevation > 0.65 ? 2 : 1);
            } else {
                cell.entities.setPopulationLog(0);
            }
        }

        this.players.forEach(p => p.reset());
        this.currentPlayerIndex = 0;
        this.turnNumber = 1;
        this.isGameOver = this.getLandCount() === 0;
        this.history = [];
    }

    get currentPlayer() {
        return this.players[this.currentPlayerIndex];
    }

    allBasesPlaced() {
        return this.players.every(p => p.hasBase);
    }

    getCell(q, r) {
        return this.boardMap.get(GameEngine.keyOf(q, r)) || null;
    }

    getNeighbors(cell) {
        return GameEngine.DIRECTIONS
            .map(d => this.getCell(cell.q + d.q, cell.r + d.r))
            .filter(Boolean);
    }

    getBaseCell(playerId) {
        return this.board.find(c => c.ownerId === playerId && c.isBase) || null;
    }

    getPlayerTerritoryCells(playerId) {
        return this.board.filter(c => c.ownerId === playerId);
    }

    getVisibleCellKeys(playerId) {
        const player = this.players.find(p => p.id === playerId) ?? this.players[playerId];
        if (!player) return new Set();

        if (!player.hasBase) {
            return new Set(this.board.map(c => GameEngine.keyOf(c.q, c.r)));
        }

        const base = this.getBaseCell(player.id);
        if (!base) return new Set();

        const visible = new Set([GameEngine.keyOf(base.q, base.r)]);
        for (const neighbor of this.getNeighbors(base)) {
            visible.add(GameEngine.keyOf(neighbor.q, neighbor.r));
        }
        return visible;
    }

    isWater(cell) {
        return !cell || cell.terrain === TERRAIN_TYPES.WATER;
    }

    getLandCount() {
        return this.board.reduce((acc, c) => acc + (c.terrain === TERRAIN_TYPES.LAND ? 1 : 0), 0);
    }

    getWaterCount() {
        return this.board.length - this.getLandCount();
    }

    getMoveValidation(cell, playerId = this.currentPlayer?.id) {
        if (!cell) return { ok: false, reason: 'out_of_bounds' };
        if (this.isGameOver) return { ok: false, reason: 'game_over' };

        const player = this.players.find(p => p.id === playerId) ?? this.players[playerId];
        if (!player) return { ok: false, reason: 'invalid_player' };

        if (player.hasBase) {
            return { ok: false, reason: 'base_already_placed' };
        }

        if (this.isWater(cell)) return { ok: false, reason: 'water' };
        if (cell.ownerId !== null) {
            return {
                ok: false,
                reason: 'occupied',
                owner: this.players.find(p => p.id === cell.ownerId) || null
            };
        }

        return { ok: true, reason: 'base' };
    }

    isValidMove(cell, playerId = this.currentPlayer?.id) {
        return this.getMoveValidation(cell, playerId).ok;
    }

    getValidMoves(playerId) {
        return this.board.filter(cell => this.isValidMove(cell, playerId));
    }

    getCellCount(playerId) {
        return this.board.reduce((acc, c) => acc + (c.ownerId === playerId ? 1 : 0), 0);
    }

    _advanceTurn() {
        const prevIndex = this.currentPlayerIndex;
        this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        if (this.currentPlayerIndex <= prevIndex) {
            this.turnNumber += 1;
        }
    }

    passTurn() {
        if (this.isGameOver) return { ok: false, reason: 'game_over' };
        const previousPlayer = this.currentPlayer;
        const previousTurn = this.turnNumber;

        this._advanceTurn();

        return {
            ok: true,
            previousPlayer,
            currentPlayer: this.currentPlayer,
            previousTurn,
            turnNumber: this.turnNumber
        };
    }

    playAt(q, r) {
        const cell = this.getCell(q, r);
        const player = this.currentPlayer;
        const validation = this.getMoveValidation(cell, player.id);

        if (!validation.ok) {
            return {
                ok: false,
                reason: validation.reason,
                cell,
                owner: validation.owner || null
            };
        }

        cell.ownerId = player.id;
        cell.isBase = true;
        player.hasBase = true;
        cell.entities.setupBaseCamp();

        this.history.push({ q, r, playerId: player.id, wasBase: true, terrain: cell.terrain });
        this._advanceTurn();

        return {
            ok: true,
            cell,
            player,
            wasBase: true,
            turnNumber: this.turnNumber,
            isGameOver: this.isGameOver
        };
    }

    getClusters() {
        const visited = new Set();
        const clusters = [];

        for (const cell of this.board) {
            if (cell.ownerId === null || this.isWater(cell)) continue;
            const k = GameEngine.keyOf(cell.q, cell.r);
            if (visited.has(k)) continue;

            const ownerId = cell.ownerId;
            const queue = [cell];
            const hexes = [];
            visited.add(k);

            while (queue.length) {
                const current = queue.shift();
                hexes.push(current);
                for (const n of this.getNeighbors(current)) {
                    const nk = GameEngine.keyOf(n.q, n.r);
                    if (!visited.has(nk) && n.ownerId === ownerId && !this.isWater(n)) {
                        visited.add(nk);
                        queue.push(n);
                    }
                }
            }
            clusters.push({ ownerId, hexes });
        }
        return clusters;
    }

    static BUILDING_CATALOG = Object.freeze([
        'muralla',
        'cuartel',
        'mercado',
        'atalaya'
    ]);

    getAdjacentMoveTargets(cell) {
        if (!cell) return [];
        return this.getNeighbors(cell).filter(n => !this.isWater(n));
    }

    constructBuilding(cell, buildingName) {
        if (!cell || this.isWater(cell) || !buildingName) {
            return { ok: false, reason: 'invalid_cell' };
        }
        cell.entities.addBuilding(buildingName);
        return { ok: true, buildingName };
    }

    moveEntity(fromCell, toCell, category, index) {
        if (!fromCell || !toCell || fromCell === toCell) {
            return { ok: false, reason: 'same_cell' };
        }
        if (this.isWater(toCell)) {
            return { ok: false, reason: 'water' };
        }
        const isAdjacent = this.getNeighbors(fromCell).some(n => n === toCell);
        if (!isAdjacent) {
            return { ok: false, reason: 'not_adjacent' };
        }

        const listMap = {
            building: fromCell.entities.buildings,
            character: fromCell.entities.characters,
            troop: fromCell.entities.troops
        };
        const sourceList = listMap[category];
        if (!sourceList || index < 0 || index >= sourceList.length) {
            return { ok: false, reason: 'missing_entity' };
        }

        const [movedItem] = sourceList.splice(index, 1);

        if (category === 'building') {
            toCell.entities.addBuilding(movedItem);
        } else if (category === 'character') {
            toCell.entities.addCharacter(movedItem);
        } else if (category === 'troop') {
            toCell.entities.addTroop(movedItem);
        }

        return { ok: true, movedItem, toCell };
    }
}