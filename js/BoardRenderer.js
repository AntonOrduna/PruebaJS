import { HexMath } from './HexMath.js';
import { TERRAIN_TYPES } from './TerrainGenerator.js';

/**
 * Renderiza el tablero hexagonal (flat-top) en un <canvas> responsive
 * y gestiona cámara (zoom/pan), niebla de guerra, hover, selección y clics.
 */
export class BoardRenderer {
    constructor({
                    canvas,
                    container,
                    hexRadius = 56,
                    onCellHover = null,
                    onCellClick = null
                }) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.container = container;
        this.hexRadius = hexRadius;
        this.onCellHover = onCellHover;
        this.onCellClick = onCellClick;

        // Estado de vista y cámara
        this.viewWidth = 900;
        this.viewHeight = 700;
        this.cameraX = 0;
        this.cameraY = 0;
        this.zoom = 1;

        // Estado de referencia
        this.engine = null;
        this.hoveredCell = null;
        this.selectedCell = null;

        // Pan / arrastre
        this.isPanning = false;
        this.didDrag = false;
        this.panStartX = 0;
        this.panStartY = 0;
        this.panOriginX = 0;
        this.panOriginY = 0;

        this._bindEvents();
        this.resize();
    }

    _bindEvents() {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.container);

        this.canvas.addEventListener('contextmenu', evt => evt.preventDefault());

        this.canvas.addEventListener('mousedown', (evt) => {
            if (evt.button === 1 || evt.button === 2 || evt.shiftKey) {
                this.isPanning = true;
                this.didDrag = false;
                this.panStartX = evt.clientX;
                this.panStartY = evt.clientY;
                this.panOriginX = this.cameraX;
                this.panOriginY = this.cameraY;
                this.canvas.classList.add('panning');
            }
        });

        window.addEventListener('mousemove', (evt) => {
            if (this.isPanning) {
                const dx = evt.clientX - this.panStartX;
                const dy = evt.clientY - this.panStartY;
                if (Math.hypot(dx, dy) > 4) this.didDrag = true;
                this.cameraX = this.panOriginX - dx / this.zoom;
                this.cameraY = this.panOriginY - dy / this.zoom;
                this.render();
                return;
            }

            if (!this.engine) return;
            const pos = this._getLocalMousePos(evt);
            if (pos.x < 0 || pos.y < 0 || pos.x > this.viewWidth || pos.y > this.viewHeight) {
                return;
            }

            const cell = this.pickCell(pos.x, pos.y);
            if (cell !== this.hoveredCell) {
                this.hoveredCell = cell;
                this.render();
                if (this.onCellHover) this.onCellHover(cell);
            }
        });

        window.addEventListener('mouseup', () => {
            if (this.isPanning) {
                this.isPanning = false;
                this.canvas.classList.remove('panning');
            }
        });

        this.canvas.addEventListener('wheel', (evt) => {
            evt.preventDefault();
            const pos = this._getLocalMousePos(evt);
            const beforeX = (pos.x - this.viewWidth / 2) / this.zoom + this.cameraX;
            const beforeY = (pos.y - this.viewHeight / 2) / this.zoom + this.cameraY;

            const factor = evt.deltaY < 0 ? 1.12 : 0.89;
            this.zoom = Math.max(0.25, Math.min(2.6, this.zoom * factor));

            this.cameraX = beforeX - (pos.x - this.viewWidth / 2) / this.zoom;
            this.cameraY = beforeY - (pos.y - this.viewHeight / 2) / this.zoom;
            this.render();
        }, { passive: false });

        this.canvas.addEventListener('click', (evt) => {
            if (this.didDrag) {
                this.didDrag = false;
                return;
            }
            if (!this.engine || !this.onCellClick) return;

            const pos = this._getLocalMousePos(evt);
            const cell = this.pickCell(pos.x, pos.y);
            if (cell) this.onCellClick(cell);
        });
    }

    _getLocalMousePos(evt) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: evt.clientX - rect.left,
            y: evt.clientY - rect.top
        };
    }

    setEngine(engine) {
        this.engine = engine;
        this.hoveredCell = null;
        this.selectedCell = null;
        this.fitToBoard();
        this.render();
    }

    setSelectedCell(cell) {
        this.selectedCell = cell || null;
        this.render();
    }

    resize() {
        const rect = this.container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.viewWidth = Math.max(240, rect.width);
        this.viewHeight = Math.max(240, rect.height);

        this.canvas.width = Math.round(this.viewWidth * dpr);
        this.canvas.height = Math.round(this.viewHeight * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        this.render();
    }

    fitToBoard() {
        if (!this.engine) return;
        const spanRadius = (this.engine.radius + 0.85) * this.hexRadius;
        const boardWidth = spanRadius * 2;
        const boardHeight = HexMath.SQRT3 * spanRadius * 2;

        const fitX = (this.viewWidth * 0.9) / boardWidth;
        const fitY = (this.viewHeight * 0.9) / boardHeight;
        this.zoom = Math.max(0.25, Math.min(1.5, Math.min(fitX, fitY)));
        this.cameraX = 0;
        this.cameraY = 0;
    }

    /**
     * Refresca el zoom y el centro de la cámara al territorio del jugador.
     */
    focusOnPlayerTerritory(engine, playerId) {
        if (!engine) return;
        const cells = engine.getPlayerTerritoryCells(playerId);
        if (!cells.length) {
            this.fitToBoard();
            this.render();
            return;
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const cell of cells) {
            const w = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
            minX = Math.min(minX, w.x - this.hexRadius * 1.8);
            maxX = Math.max(maxX, w.x + this.hexRadius * 1.8);
            minY = Math.min(minY, w.y - this.hexRadius * 1.8);
            maxY = Math.max(maxY, w.y + this.hexRadius * 1.8);
        }

        this.cameraX = (minX + maxX) / 2;
        this.cameraY = (minY + maxY) / 2;

        const spanW = Math.max(this.hexRadius * 3, maxX - minX);
        const spanH = Math.max(this.hexRadius * 3, maxY - minY);
        const fitX = (this.viewWidth * 0.65) / spanW;
        const fitY = (this.viewHeight * 0.65) / spanH;

        this.zoom = Math.max(0.55, Math.min(2.2, Math.min(fitX, fitY)));
        this.render();
    }

    worldToScreen(wx, wy) {
        return {
            x: this.viewWidth / 2 + (wx - this.cameraX) * this.zoom,
            y: this.viewHeight / 2 + (wy - this.cameraY) * this.zoom
        };
    }

    pickCell(screenX, screenY) {
        if (!this.engine) return null;
        const wx = (screenX - this.viewWidth / 2) / this.zoom + this.cameraX;
        const wy = (screenY - this.viewHeight / 2) / this.zoom + this.cameraY;
        const axial = HexMath.worldToAxial(wx, wy, this.hexRadius);
        return this.engine.getCell(axial.q, axial.r);
    }

    _getLandFill(cell) {
        const elev = typeof cell.elevation === 'number'
            ? Math.max(0, Math.min(1, (cell.elevation - 0.35) * 1.4))
            : 0.5;
        const r = Math.round(122 + elev * 46); // 122..168
        const g = Math.round(78 + elev * 34);  // 78..112
        const b = Math.round(46 + elev * 22);  // 46..68
        return `rgb(${r}, ${g}, ${b})`;
    }

    _traceHexPath(cx, cy, radius) {
        const ctx = this.ctx;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const corner = HexMath.getCorner(cx, cy, radius, i);
            if (i === 0) ctx.moveTo(corner.x, corner.y);
            else ctx.lineTo(corner.x, corner.y);
        }
        ctx.closePath();
    }

    _drawHexagon(cx, cy, radius, fillColor, strokeColor, lineWidth) {
        const ctx = this.ctx;
        this._traceHexPath(cx, cy, radius);
        ctx.fillStyle = fillColor;
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }

    _drawClusters(clusters, visibleKeys) {
        const ctx = this.ctx;
        const hexR = this.hexRadius * this.zoom;
        const gapRadius = hexR + Math.max(1, 1.5 * this.zoom);

        for (const cluster of clusters) {
            const player = this.engine.players[cluster.ownerId];
            if (!player) continue;

            const visibleHexes = cluster.hexes.filter(h =>
                visibleKeys.has(HexMath.keyOf(h.q, h.r))
            );
            if (visibleHexes.length === 0) continue;

            const clusterSet = new Set(visibleHexes.map(h => HexMath.keyOf(h.q, h.r)));

            // Relleno continuo del territorio
            ctx.save();
            ctx.fillStyle = player.territory;
            for (const cell of visibleHexes) {
                const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
                const screen = this.worldToScreen(world.x, world.y);
                this._traceHexPath(screen.x, screen.y, gapRadius);
                ctx.fill();
            }
            ctx.restore();

            // Contorno exterior continuo
            ctx.save();
            ctx.strokeStyle = player.color;
            ctx.lineWidth = Math.max(2, 4 * this.zoom);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (const cell of visibleHexes) {
                const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
                const screen = this.worldToScreen(world.x, world.y);

                for (let dirIdx = 0; dirIdx < 6; dirIdx++) {
                    const dir = HexMath.DIRECTIONS[dirIdx];
                    const nKey = HexMath.keyOf(cell.q + dir.q, cell.r + dir.r);
                    if (clusterSet.has(nKey)) continue;

                    const p1 = HexMath.getCorner(screen.x, screen.y, hexR, dirIdx);
                    const p2 = HexMath.getCorner(screen.x, screen.y, hexR, (dirIdx + 1) % 6);
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }
    }

    render() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.viewWidth, this.viewHeight);
        if (!this.engine) return;

        const engine = this.engine;
        const activePlayer = engine.currentPlayer;
        const visibleKeys = engine.getVisibleCellKeys(activePlayer.id);
        const clusters = engine.getClusters();
        const hexR = this.hexRadius * this.zoom;

        // 1. Celdas base (niebla, agua clara, terreno marrón)
        for (const cell of engine.board) {
            const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
            const pos = this.worldToScreen(world.x, world.y);
            const isVisible = visibleKeys.has(HexMath.keyOf(cell.q, cell.r));

            if (!isVisible) {
                this._drawHexagon(
                    pos.x,
                    pos.y,
                    Math.max(2, hexR - 1.5 * this.zoom),
                    '#11131d',
                    '#23273a',
                    Math.max(1, 1.5 * this.zoom)
                );
                continue;
            }

            const isWater = cell.terrain === TERRAIN_TYPES.WATER;
            const isValid = !engine.isGameOver && engine.isValidMove(cell, activePlayer.id);
            const isHovered = this.hoveredCell === cell;
            const isSelected = this.selectedCell === cell;

            let fill = isWater ? '#bae6fd' : this._getLandFill(cell);
            let stroke = isWater ? '#7dd3fc' : '#5c3d26';
            let lineWidth = Math.max(1, 2 * this.zoom);

            if (cell.ownerId !== null) {
                fill = isWater ? '#93c5fd' : '#6e472b';
                stroke = 'rgba(255, 255, 255, 0.2)';
                lineWidth = Math.max(1, 1.5 * this.zoom);
            }

            if (isHovered) {
                stroke = isValid ? '#fef08a' : '#f43f5e';
                lineWidth = Math.max(2, 3.5 * this.zoom);
                if (isValid && cell.ownerId === null && !isWater) {
                    fill = '#a9744d';
                } else if (isWater) {
                    fill = '#e0f2fe';
                }
            }

            if (isSelected) {
                stroke = '#f9e2af';
                lineWidth = Math.max(3, 4.5 * this.zoom);
            }

            this._drawHexagon(pos.x, pos.y, Math.max(2, hexR - 1.5 * this.zoom), fill, stroke, lineWidth);
        }

        // 2. Territorios continuos (solo visibles)
        this._drawClusters(clusters, visibleKeys);

        // 3. Bases, etiquetas e indicadores de población/edificios
        for (const cell of engine.board) {
            if (!visibleKeys.has(HexMath.keyOf(cell.q, cell.r))) continue;

            const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
            const pos = this.worldToScreen(world.x, world.y);
            const isWater = cell.terrain === TERRAIN_TYPES.WATER;

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            if (cell.isBase && cell.ownerId !== null) {
                const owner = engine.players[cell.ownerId];
                ctx.fillStyle = owner.color;
                ctx.font = `bold ${Math.max(14, Math.round(28 * this.zoom))}px sans-serif`;
                ctx.fillText('★', pos.x, pos.y - 4 * this.zoom);

                ctx.fillStyle = '#eff1f5';
                ctx.font = `bold ${Math.max(8, Math.round(11 * this.zoom))}px sans-serif`;
                ctx.fillText(`J${cell.ownerId + 1}`, pos.x, pos.y + 16 * this.zoom);
            } else if (cell.ownerId !== null && hexR >= 22) {
                ctx.fillStyle = '#f8fafc';
                ctx.font = `bold ${Math.max(9, Math.round(12 * this.zoom))}px sans-serif`;
                ctx.fillText(`J${cell.ownerId + 1}`, pos.x, pos.y);
            } else if (hexR >= 24) {
                ctx.fillStyle = isWater ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 248, 240, 0.78)';
                ctx.font = `${Math.max(8, Math.round(11 * this.zoom))}px monospace`;
                ctx.fillText(`${cell.q},${cell.r}`, pos.x, pos.y);
            }
        }
    }

    destroy() {
        this.resizeObserver?.disconnect();
    }
}