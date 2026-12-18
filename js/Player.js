export class Player {
    constructor({ id, name, color, territory }) {
        this.id = id;
        this.name = name;
        this.color = color;
        this.territory = territory;
        this.hasBase = false;
    }

    reset() {
        this.hasBase = false;
    }
}