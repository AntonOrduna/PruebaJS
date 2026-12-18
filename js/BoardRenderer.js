import { HexMath } from './HexMath.js';

/**
 * Renderiza el tablero hexagonal (flat-top) en un <canvas> responsive
 * y gestiona cámara (zoom/pan), hover y conversión de clic a coordenadas axiales.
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

        // Referencia al último estado dibujado
        this.engine = null;
        this.hoveredCell = null;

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
            this.zoom = Math.max(0.25, Math.min(2.4, this.zoom * factor));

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
        this.fitToBoard();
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

    _drawClusters(clusters) {
        const ctx = this.ctx;
        const hexR = this.hexRadius * this.zoom;
        const gapRadius = hexR + Math.max(1, 1.5 * this.zoom);

        for (const cluster of clusters) {
            const player = this.engine.players[cluster.ownerId];
            if (!player) continue;

            const clusterSet = new Set(cluster.hexes.map(h => HexMath.keyOf(h.q, h.r)));

            // Relleno continuo del territorio
            ctx.save();
            ctx.fillStyle = player.territory;
            for (const cell of cluster.hexes) {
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

            for (const cell of cluster.hexes) {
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
        const clusters = engine.getClusters();
        const hexR = this.hexRadius * this.zoom;

        // 1. Celdas base
        for (const cell of engine.board) {
            const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
            const pos = this.worldToScreen(world.x, world.y);

            const isValid = !engine.isGameOver && engine.isValidMove(cell, activePlayer.id);
            const isHovered = this.hoveredCell === cell;

            let fill = '#313244';
            let stroke = '#585b70';
            let lineWidth = Math.max(1, 2 * this.zoom);

            if (isValid && activePlayer.hasBase) {
                fill = '#3b4252';
                stroke = activePlayer.color;
                lineWidth = Math.max(1.5, 2.5 * this.zoom);
            }

            if (cell.ownerId !== null) {
                fill = '#252636';
                stroke = 'rgba(255, 255, 255, 0.1)';
                lineWidth = Math.max(1, 1.5 * this.zoom);
            }

            if (isHovered) {
                stroke = isValid ? '#f9e2af' : '#f38ba8';
                lineWidth = Math.max(2, 3.5 * this.zoom);
                if (isValid && cell.ownerId === null) fill = '#45475a';
            }

            this._drawHexagon(pos.x, pos.y, Math.max(2, hexR - 1.5 * this.zoom), fill, stroke, lineWidth);
        }

        // 2. Territorios continuos
        this._drawClusters(clusters);

        // 3. Bases y etiquetas
        for (const cell of engine.board) {
            const world = HexMath.axialToWorld(cell.q, cell.r, this.hexRadius);
            const pos = this.worldToScreen(world.x, world.y);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            if (cell.isBase && cell.ownerId !== null) {
                const owner = engine.players[cell.ownerId];
                ctx.fillStyle = owner.color;
                ctx.font = `bold ${Math.max(14, Math.round(28 * this.zoom))}px sans-serif`;
                ctx.fillText('★', pos.x, pos.y - 2 * this.zoom);

                ctx.fillStyle = '#eff1f5';
                ctx.font = `bold ${Math.max(8, Math.round(11 * this.zoom))}px sans-serif`;
                ctx.fillText(`J${cell.ownerId + 1}`, pos.x, pos.y + 18 * this.zoom);
            } else if (cell.ownerId !== null && hexR >= 22) {
                ctx.fillStyle = 'rgba(239, 241, 245, 0.72)';
                ctx.font = `bold ${Math.max(9, Math.round(12 * this.zoom))}px sans-serif`;
                ctx.fillText(`J${cell.ownerId + 1}`, pos.x, pos.y);
            } else if (hexR >= 24) {
                ctx.fillStyle = 'rgba(166, 173, 200, 0.65)';
                ctx.font = `${Math.max(8, Math.round(11 * this.zoom))}px monospace`;
                ctx.fillText(`${cell.q},${cell.r}`, pos.x, pos.y);
            }
        }
    }

    destroy() {
        this.resizeObserver?.disconnect();
    }
}