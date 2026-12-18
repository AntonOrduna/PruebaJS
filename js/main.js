import { Player } from './Player.js';
import { GameEngine } from './GameEngine.js';
import { BoardRenderer } from './BoardRenderer.js';
import { UiController } from './UiController.js';

const BOARD_RADIUS = 4;
const HEX_RADIUS = 56;

const players = [
    new Player({ id: 0, name: 'Jugador 1', color: '#f38ba8', territory: 'rgba(243, 139, 168, 0.34)' }),
    new Player({ id: 1, name: 'Jugador 2', color: '#89b4fa', territory: 'rgba(137, 180, 250, 0.34)' }),
    new Player({ id: 2, name: 'Jugador 3', color: '#a6e3a1', territory: 'rgba(166, 227, 161, 0.34)' }),
    new Player({ id: 3, name: 'Jugador 4', color: '#fab387', territory: 'rgba(250, 179, 135, 0.34)' })
];

const engine = new GameEngine({ radius: BOARD_RADIUS, players });

const ui = new UiController({
    infoElement: document.getElementById('info'),
    phaseBadgeElement: document.getElementById('phaseBadge'),
    playerPanels: [
        document.getElementById('player-0'),
        document.getElementById('player-1'),
        document.getElementById('player-2'),
        document.getElementById('player-3')
    ],
    resetViewButton: document.getElementById('resetViewBtn'),
    resetButton: document.getElementById('resetBtn'),
    onResetView: () => {
        renderer.fitToBoard();
        renderer.render();
    },
    onResetGame: () => {
        engine.reset();
        renderer.setEngine(engine);
        ui.render(
            engine,
            `Turno del ${engine.currentPlayer.name}: elige una celda libre para colocar tu base inicial (★)`
        );
    }
});

function formatGameOverMessage() {
    const { maxCount, winners } = engine.getWinners();
    if (winners.length === 1) {
        return `¡Fin de la partida! Gana ${winners[0].name} con ${maxCount} celdas.`;
    }
    const names = winners.map(w => w.name).join(', ');
    return `¡Fin de la partida! Empate (${maxCount} celdas): ${names}.`;
}

const renderer = new BoardRenderer({
    canvas: document.getElementById('gameCanvas'),
    container: document.getElementById('canvasWrap'),
    hexRadius: HEX_RADIUS,
    onCellClick: (cell) => {
        const result = engine.playAt(cell.q, cell.r);

        if (!result.ok) {
            if (result.reason === 'occupied') {
                ui.setInfo(
                    `La celda (${cell.q}, ${cell.r}) pertenece a ${result.owner.name}. De momento no se puede conquistar.`
                );
            } else if (result.reason === 'not_adjacent') {
                ui.setInfo(
                    `Movimiento no válido: ${engine.currentPlayer.name} debe elegir una celda libre adyacente a su territorio.`
                );
            }
            return;
        }

        renderer.render();

        if (result.isGameOver) {
            ui.render(engine, formatGameOverMessage());
            return;
        }

        const actionMsg = result.wasBase
            ? `${result.player.name} puso su base en (${cell.q}, ${cell.r})`
            : `${result.player.name} se expandió a (${cell.q}, ${cell.r})`;

        const skipNote = result.skipped.length > 0
            ? ` (Sin hueco: ${result.skipped.join(', ')})`
            : '';

        const nextPlayer = engine.currentPlayer;
        const nextHint = nextPlayer.hasBase
            ? 'expándete a una celda adyacente libre'
            : 'coloca tu base inicial (★)';

        ui.render(engine, `${actionMsg}${skipNote} · Turno del ${nextPlayer.name}: ${nextHint}`);
    }
});

renderer.setEngine(engine);
ui.render(
    engine,
    `Turno del ${engine.currentPlayer.name}: elige una celda libre para colocar tu base inicial (★)`
);