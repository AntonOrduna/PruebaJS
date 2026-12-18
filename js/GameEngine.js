import { HexMath } from './HexMath.js';

/**
 * Motor de reglas del juego de expansión territorial hexagonal.
 * No depende del DOM ni de <canvas>.
 */
export class GameEngine {
    constructor({ radius = 4, players = [] }) {
        this.radius = radius;
        this.players = players;
        this.history = [];
        this.board = [];
        this.boardMap = new Map();
        this.currentPlayerIndex = 0;
        this.isGameOver = false;
        this.reset();
    }

    reset() {
        this.board = [];
        this.boardMap = new Map();

        for (let q = -this.radius; q <= this.radius; q++) {
            const r1 = Math.max(-this.radius, -q - this.radius);
            const r2 = Math.min(this.radius, -q + this.radius);
            for (let r = r1; r <= r2; r++) {
                const cell = { q, r, ownerId: null, isBase: false };
                this.board.push(cell);
                this.boardMap.set(HexMath.keyOf(q, r), cell);
            }
        }

        this.players.forEach(player => player.reset());
        this.currentPlayerIndex = 0;
        this.isGameOver = false;
        this.history = [];
    }

    get currentPlayer() {
        return this.players[this.currentPlayerIndex];
    }

    getCell(q, r) {
        return this.boardMap.get(HexMath.keyOf(q, r)) || null;
    }

    getNeighbors(cell) {
        if (!cell) return [];
        return HexMath.getNeighborCoords(cell.q, cell.r)
            .map(coord => this.getCell(coord.q, coord.r))
            .filter(Boolean);
    }

    allBasesPlaced() {
        return this.players.every(player => player.hasBase);
    }

    isValidMove(cell, playerId = this.currentPlayer?.id) {
        if (!cell || this.isGameOver) return false;
        // Sin conquista: solo celdas vacías
        if (cell.ownerId !== null) return false;

        const player = this.players[playerId];
        if (!player) return false;

        // Primera jugada: cualquier celda libre para colocar la base
        if (!player.hasBase) return true;

        // Expansión: celda libre adyacente a su propio territorio
        return this.getNeighbors(cell).some(neighbor => neighbor.ownerId === playerId);
    }

    getValidMoves(playerId) {
        return this.board.filter(cell => this.isValidMove(cell, playerId));
    }

    getCellCount(playerId) {
        return this.board.reduce((total, cell) => total + (cell.ownerId === playerId ? 1 : 0), 0);
    }

    getClusters() {
        return HexMath.findClusters(this.board, cell => this.getNeighbors(cell));
    }

    getWinners() {
        const scores = this.players.map(player => ({
            player,
            count: this.getCellCount(player.id)
        }));
        const maxCount = Math.max(...scores.map(entry => entry.count));
        return {
            maxCount,
            winners: scores.filter(entry => entry.count === maxCount).map(entry => entry.player)
        };
    }

    playAt(q, r) {
        if (this.isGameOver) {
            return { ok: false, reason: 'game_over', cell: this.getCell(q, r) };
        }

        const cell = this.getCell(q, r);
        const player = this.currentPlayer;

        if (!cell) {
            return { ok: false, reason: 'out_of_bounds', cell: null };
        }

        if (cell.ownerId !== null) {
            return { ok: false, reason: 'occupied', cell, owner: this.players[cell.ownerId] };
        }

        if (!this.isValidMove(cell, player.id)) {
            return { ok: false, reason: 'not_adjacent', cell };
        }

        const wasBase = !player.hasBase;
        cell.ownerId = player.id;
        cell.isBase = wasBase;
        player.hasBase = true;

        this.history.push({ q, r, playerId: player.id, wasBase });

        const skipped = [];
        let foundNextPlayer = false;

        for (let step = 1; step <= this.players.length; step++) {
            const nextIndex = (this.currentPlayerIndex + step) % this.players.length;
            const candidate = this.players[nextIndex];
            if (this.getValidMoves(candidate.id).length > 0) {
                this.currentPlayerIndex = nextIndex;
                foundNextPlayer = true;
                break;
            }
            skipped.push(candidate.name);
        }

        if (!foundNextPlayer) {
            this.isGameOver = true;
        }

        return {
            ok: true,
            cell,
            player,
            wasBase,
            skipped,
            isGameOver: this.isGameOver
        };
    }
}