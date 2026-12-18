export const DEFAULT_BASE_BUILDINGS = Object.freeze([
    'tienda de jefe',
    'tienda'
]);

/**
 * Gestiona el contenido de una celda:
 * - populationLog: entero logarítmico (2 -> 100, 3 -> 1.000, 4 -> 10.000...)
 * - buildings: edificios presentes en la celda
 * - characters: personajes en la celda
 * - troops: tropas en la celda
 */
export class CellEntities {
    constructor({
                    populationLog = 0,
                    buildings = [],
                    characters = [],
                    troops = []
                } = {}) {
        this.populationLog = Math.max(0, Math.trunc(populationLog));
        this.buildings = [...buildings];
        this.characters = [...characters];
        this.troops = [...troops];
    }

    static logToPopulation(populationLog) {
        const exp = Math.max(0, Math.trunc(populationLog));
        if (exp === 0) return 0;
        return 10 ** exp;
    }

    get population() {
        return CellEntities.logToPopulation(this.populationLog);
    }

    setPopulationLog(value) {
        this.populationLog = Math.max(0, Math.trunc(value));
    }

    addBuilding(building) {
        if (!building) return;
        this.buildings.push(building);
    }

    addCharacter(character) {
        if (!character) return;
        this.characters.push(character);
    }

    addTroop(troop) {
        if (!troop) return;
        this.troops.push(troop);
    }

    setupBaseCamp() {
        for (const name of DEFAULT_BASE_BUILDINGS) {
            if (!this.buildings.some(b => (typeof b === 'string' ? b : b.name) === name)) {
                this.buildings.push(name);
            }
        }
        if (this.populationLog < 2) {
            this.populationLog = 2; // 100 habitantes iniciales en la base
        }
        if (this.characters.length === 0) {
            this.characters.push('Jefe de clan');
        }
        if (this.troops.length === 0) {
            this.troops.push({ name: 'Guardia de base', count: 10 });
        }
    }

    reset() {
        this.populationLog = 0;
        this.buildings = [];
        this.characters = [];
        this.troops = [];
    }
}