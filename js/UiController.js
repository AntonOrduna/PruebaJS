import { CellEntities } from './CellEntities.js';
import { GameEngine } from './GameEngine.js';

export class UiController {
    constructor({
                    infoElement,
                    phaseBadgeElement,
                    playerPanels,
                    inspectorElement,
                    selectionElement,
                    resetViewButton,
                    passTurnButton,
                    resetButton,
                    onResetView = null,
                    onPassTurn = null,
                    onResetGame = null,
                    onSelectEntity = null,
                    onBuildOption = null,
                    onMoveOption = null
                }) {
        this.infoElement = infoElement;
        this.phaseBadgeElement = phaseBadgeElement;
        this.playerPanels = playerPanels ?? [];
        this.inspectorElement = inspectorElement;
        this.selectionElement = selectionElement;
        this.resetViewButton = resetViewButton;
        this.passTurnButton = passTurnButton;
        this.resetButton = resetButton;
        this.onResetView = onResetView;
        this.onPassTurn = onPassTurn;
        this.onResetGame = onResetGame;
        this.onSelectEntity = onSelectEntity;
        this.onBuildOption = onBuildOption;
        this.onMoveOption = onMoveOption;

        this._bindEvents();
    }

    _bindEvents() {
        this.resetViewButton?.addEventListener('click', () => this.onResetView?.());
        this.passTurnButton?.addEventListener('click', () => this.onPassTurn?.());
        this.resetButton?.addEventListener('click', () => this.onResetGame?.());

        this.inspectorElement?.addEventListener('click', (evt) => {
            const btn = evt.target.closest('[data-entity-category]');
            if (!btn) return;
            this.onSelectEntity?.({
                category: btn.dataset.entityCategory,
                index: Number(btn.dataset.entityIndex)
            });
        });

        this.selectionElement?.addEventListener('click', (evt) => {
            const buildBtn = evt.target.closest('[data-build-name]');
            if (buildBtn) {
                this.onBuildOption?.(buildBtn.dataset.buildName);
                return;
            }

            const moveBtn = evt.target.closest('[data-move-target]');
            if (moveBtn) {
                const [q, r] = moveBtn.dataset.moveTarget.split(',').map(Number);
                this.onMoveOption?.({ q, r });
            }
        });
    }

    setInfo(message) {
        if (this.infoElement) {
            this.infoElement.textContent = message;
        }
    }

    updatePhase(engine) {
        if (!this.phaseBadgeElement || !engine) return;
        const phaseText = engine.allBasesPlaced() ? 'Fase 2: Expansión / Turnos' : 'Fase 1: Bases iniciales';
        this.phaseBadgeElement.textContent = `Turno ${engine.turnNumber} · ${phaseText}`;
    }

    renderPlayers(engine) {
        if (!engine) return;
        const hideOtherPlayers = engine.turnNumber >= 2;
        const activeId = engine.currentPlayer?.id;

        document.body.classList.toggle('turn-2-plus', hideOtherPlayers);

        engine.players.forEach((player, index) => {
            const panel = this.playerPanels[index];
            if (!panel) return;

            const isCurrent = !engine.isGameOver && player.id === activeId;
            const shouldHide = hideOtherPlayers && !isCurrent;
            panel.classList.toggle('hidden-by-turn', shouldHide);
            panel.classList.toggle('active', isCurrent);
            panel.style.borderLeft = `6px solid ${player.color}`;

            if (shouldHide) {
                panel.innerHTML = '';
                return;
            }

            const cellCount = engine.getCellCount(player.id);
            panel.innerHTML = `
                <div class="player-header">
                    <span class="player-name" style="color: ${player.color}">${player.name}</span>
                    <span class="player-count">${cellCount} ${cellCount === 1 ? 'casilla' : 'casillas'}</span>
                </div>
                <div class="player-stats">
                    <span>Casillas poseídas: <strong>${cellCount}</strong></span>
                    <span class="status-muted">${isCurrent ? 'Turno actual' : 'En espera'}</span>
                </div>
            `;
        });
    }

    renderCellInspector(engine, cell, selectedEntity = null) {
        if (!this.inspectorElement) return;

        if (!cell || !engine) {
            this.inspectorElement.innerHTML = `
                <h3>Detalle de celda</h3>
                <p class="status-muted">Haz clic en una celda visible para ver su contenido.</p>
            `;
            return;
        }

        const owner = cell.ownerId !== null ? engine.players[cell.ownerId] : null;
        const entities = cell.entities ?? new CellEntities();
        const popLog = entities.populationLog ?? 0;
        const popEstimated = CellEntities.logToPopulation(popLog).toLocaleString('es-ES');

        const renderSelectableList = (items, category, emoji, emptyText, formatter) => {
            if (!items || items.length === 0) {
                return `<li class="empty-item">${emptyText}</li>`;
            }
            return items.map((item, index) => {
                const isSelected = selectedEntity
                    && selectedEntity.category === category
                    && selectedEntity.index === index;
                return `
                    <li>
                        <button
                            type="button"
                            class="entity-btn ${isSelected ? 'selected' : ''}"
                            data-entity-category="${category}"
                            data-entity-index="${index}"
                        >
                            <span class="entity-emoji">${emoji}</span>
                            <span>${formatter(item)}</span>
                        </button>
                    </li>
                `;
            }).join('');
        };

        this.inspectorElement.innerHTML = `
            <div class="inspector-header">
                <h3>Celda (${cell.q}, ${cell.r})</h3>
                <span class="terrain-pill">${cell.terrain === 'water' ? 'Agua' : 'Terreno'}</span>
            </div>
            <p class="inspector-owner">
                Propietario: <strong>${owner ? owner.name : 'Libre'}</strong>${cell.isBase ? ' · Base (★)' : ''}
            </p>
            <div class="inspector-pop">
                <span>Población (log): <strong>${popLog}</strong></span>
                <span class="status-muted">≈ ${popEstimated} hab.</span>
            </div>

            <div class="inspector-section">
                <h4>Edificios (${entities.buildings.length})</h4>
                <ul class="entity-list">
                    ${renderSelectableList(entities.buildings, 'building', '🏛️', 'Sin edificios', b => typeof b === 'string' ? b : b.name)}
                </ul>
            </div>

            <div class="inspector-section">
                <h4>Personajes (${entities.characters.length})</h4>
                <ul class="entity-list">
                    ${renderSelectableList(entities.characters, 'character', '🧙', 'Sin personajes', c => typeof c === 'string' ? c : c.name)}
                </ul>
            </div>

            <div class="inspector-section">
                <h4>Tropas (${entities.troops.length})</h4>
                <ul class="entity-list">
                    ${renderSelectableList(entities.troops, 'troop', '⚔️', 'Sin tropas', t => typeof t === 'string' ? t : `${t.name} (${t.count})`)}
                </ul>
            </div>
        `;
    }

    renderSelectionPanel(engine, cell, selectedEntity, moveModeActive = false) {
        if (!this.selectionElement) return;

        if (!cell || !selectedEntity) {
            this.selectionElement.innerHTML = `
                <h3>Selección</h3>
                <p class="status-muted">Selecciona un edificio, personaje o tropa en el visor de celda.</p>
            `;
            return;
        }

        const listMap = {
            building: cell.entities?.buildings ?? [],
            character: cell.entities?.characters ?? [],
            troop: cell.entities?.troops ?? []
        };
        const item = listMap[selectedEntity.category]?.[selectedEntity.index];

        if (!item) {
            this.selectionElement.innerHTML = `
                <h3>Selección</h3>
                <p class="status-muted">El elemento ya no está en esta celda.</p>
            `;
            return;
        }

        const label = typeof item === 'string' ? item : `${item.name}${item.count ? ` (${item.count})` : ''}`;

        if (selectedEntity.category === 'building') {
            const optionsHtml = GameEngine.BUILDING_CATALOG.map(name => `
                <button type="button" class="action-chip" data-build-name="${name}">
                    🏗️ Construir ${name}
                </button>
            `).join('');

            this.selectionElement.innerHTML = `
                <h3>Edificio seleccionado</h3>
                <p class="selection-title">🏛️ <strong>${label}</strong></p>
                <div class="selection-actions">
                    <span class="status-muted">Opciones de construir:</span>
                    <div class="action-grid">${optionsHtml}</div>
                </div>
            `;
            return;
        }

        const categoryEmoji = selectedEntity.category === 'troop' ? '⚔️' : '🧙';
        const targets = engine.getAdjacentMoveTargets(cell);
        const targetButtons = targets.length > 0
            ? targets.map(t => `
                <button type="button" class="action-chip" data-move-target="${t.q},${t.r}">
                    ➡️ Mover a (${t.q}, ${t.r})
                </button>
            `).join('')
            : '<p class="empty-item">Sin celdas terrestres adyacentes.</p>';

        this.selectionElement.innerHTML = `
            <h3>${selectedEntity.category === 'troop' ? 'Tropa seleccionada' : 'Personaje seleccionado'}</h3>
            <p class="selection-title">${categoryEmoji} <strong>${label}</strong></p>
            <div class="selection-actions">
                <span class="status-muted">Opciones de mover ${moveModeActive ? '(modo activo)' : ''}:</span>
                <div class="action-grid">${targetButtons}</div>
            </div>
        `;
    }

    render(engine, message = null, selectedCell = null, selectedEntity = null, moveModeActive = false) {
        this.updatePhase(engine);
        this.renderPlayers(engine);
        this.renderCellInspector(engine, selectedCell, selectedEntity);
        this.renderSelectionPanel(engine, selectedCell, selectedEntity, moveModeActive);
        if (message !== null) {
            this.setInfo(message);
        }
    }
}
