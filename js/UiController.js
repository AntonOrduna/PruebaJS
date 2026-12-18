/**
 * Controla la interfaz DOM del juego (paneles de jugadores, fase, mensajes y botones)
 * a partir del estado de GameEngine.
 */
export class UiController {
    constructor({
        infoElement,
        phaseBadgeElement,
        playerPanels, // Array de elementos DOM (#player-0, #player-1, ...)
        resetViewButton,
        resetButton,
        onResetView = null,
        onResetGame = null
    }) {
        this.infoElement = infoElement;
        this.phaseBadgeElement = phaseBadgeElement;
        this.playerPanels = playerPanels;
        this.resetViewButton = resetViewButton;
        this.resetButton = resetButton;
        this.onResetView = onResetView;
        this.onResetGame = onResetGame;

        this._bindEvents();
    }

    _bindEvents() {
        this.resetViewButton?.addEventListener('click', () => {
            this.onResetView?.();
        });

        this.resetButton?.addEventListener('click', () => {
            this.onResetGame?.();
        });
    }

    setInfo(message) {
        if (this.infoElement) {
            this.infoElement.textContent = message;
        }
    }

    updatePhase(engine) {
        if (!this.phaseBadgeElement || !engine) return;

        if (engine.isGameOver) {
            this.phaseBadgeElement.textContent = 'Partida finalizada';
        } else if (!engine.allBasesPlaced()) {
            this.phaseBadgeElement.textContent = 'Fase 1: Bases iniciales';
        } else {
            this.phaseBadgeElement.textContent = 'Fase 2: Expansión';
        }
    }

    renderPlayers(engine) {
        if (!engine) return;

        engine.players.forEach((player, index) => {
            const panel = this.playerPanels[index];
            if (!panel) return;

            const isCurrent = !engine.isGameOver && index === engine.currentPlayerIndex;
            const cellCount = engine.getCellCount(player.id);
            const validMovesCount = engine.getValidMoves(player.id).length;

            panel.classList.toggle('active', isCurrent);
            panel.style.borderLeftColor = player.color;

            let stateLabel = 'Esperando base';
            if (player.hasBase) {
                stateLabel = validMovesCount > 0
                    ? `${validMovesCount} expansiones posibles`
                    : 'Sin salidas libres';
            }

            panel.innerHTML = `
                <div class="player-name">
                    <span style="color: ${player.color}">${player.name}</span>
                    ${isCurrent ? '<span class="turn-tag">TURNO</span>' : ''}
                </div>
                <div class="player-stats">
                    <span>Territorio: <strong>${cellCount}</strong> ${cellCount === 1 ? 'celda' : 'celdas'}</span>
                    <span class="status-muted">${stateLabel}</span>
                </div>
            `;
        });
    }

    render(engine, message = null) {
        this.updatePhase(engine);
        this.renderPlayers(engine);
        if (message !== null) {
            this.setInfo(message);
        }
    }
}
