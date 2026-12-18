import { Player } from './Player.js';
import { TerrainGenerator } from './TerrainGenerator.js';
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

const terrainGenerator = new TerrainGenerator({
    seed: Date.now(),
    landRatio: 0.62,
    continentCount: 2,
    scale: 2.6,
    detailWeight: 0.28
});

const engine = new GameEngine({
    radius: BOARD_RADIUS,
    players,
    terrainGenerator
});

let selectedCell = null;
let selectedEntity = null;
let moveModeActive = false;

function syncCameraForTurn() {
    if (engine.turnNumber >= 2) {
        renderer.focusOnPlayerTerritory(engine, engine.currentPlayer.id);
    } else {
        renderer.fitToBoard();
        renderer.render();
    }
}

function formatTurnMessage(player) {
    if (!player.hasBase) {
        return `Turno ${engine.turnNumber} · ${player.name}: elige una celda de tierra libre para tu base (★).`;
    }
    return `Turno ${engine.turnNumber} · ${player.name}: revisa tu entorno o pulsa Pasar turno.`;
}

const ui = new UiController({
    infoElement: document.getElementById('info'),
    phaseBadgeElement: document.getElementById('phaseBadge'),
    playerPanels: [
        document.getElementById('player-0'),
        document.getElementById('player-1'),
        document.getElementById('player-2'),
        document.getElementById('player-3')
    ],
    inspectorElement: document.getElementById('cellInspector'),
    resetViewButton: document.getElementById('resetViewBtn'),
    passTurnButton: document.getElementById('passTurnBtn'),
    resetButton: document.getElementById('resetBtn'),
    onResetView: () => syncCameraForTurn(),
    onPassTurn: () => {
        const res = engine.passTurn();
        if (!res.ok) return;
        selectedCell = engine.getBaseCell(engine.currentPlayer.id) || null;
        renderer.setSelectedCell(selectedCell);
        syncCameraForTurn();
        ui.render(
            engine,
            `${res.previousPlayer.name} pasó turno · ${formatTurnMessage(res.currentPlayer)}`,
            selectedCell
        );
    },
    onResetGame: () => {
        selectedCell = null;
        const nextSeed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
        engine.reset({ seed: nextSeed });
        renderer.setEngine(engine);
        renderer.setSelectedCell(null);
        renderer.fitToBoard();
        renderer.render();
        ui.render(engine, formatTurnMessage(engine.currentPlayer), null);
    }
});

const renderer = new BoardRenderer({
    canvas: document.getElementById('gameCanvas'),
    container: document.getElementById('canvasWrap'),
    hexRadius: HEX_RADIUS,
    onCellClick: (cell) => {
        selectedCell = cell;
        renderer.setSelectedCell(cell);

        const activeBefore = engine.currentPlayer;
        const result = engine.playAt(cell.q, cell.r);

        if (!result.ok) {
            let msg = `Celda (${cell.q}, ${cell.r}) seleccionada.`;
            if (result.reason === 'base_already_placed') {
                msg = `${activeBefore.name} ya colocó su base; no puede poner más celdas.`;
            } else if (result.reason === 'water') {
                msg = `La celda (${cell.q}, ${cell.r}) es agua y no se puede ocupar.`;
            } else if (result.reason === 'occupied') {
                msg = `La celda (${cell.q}, ${cell.r}) pertenece a ${result.owner?.name ?? 'otro jugador'}.`;
            }
            ui.render(engine, msg, selectedCell);
            return;
        }

        syncCameraForTurn();
        ui.render(
            engine,
            `${result.player.name} colocó su base (con tienda de jefe y tienda) en (${cell.q}, ${cell.r}) · ${formatTurnMessage(engine.currentPlayer)}`,
            selectedCell
        );
    }
});

renderer.setEngine(engine);
renderer.fitToBoard();
renderer.render();
ui.render(engine, formatTurnMessage(engine.currentPlayer), null);