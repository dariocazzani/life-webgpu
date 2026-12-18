export function advance(board, width, height, birth = [3], survive = [2, 3]) {
    return board.map((age, index) => {
        const x = index % width;
        const y = Math.floor(index / width);
        let neighbors = 0;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = (x + dx + width) % width;
                const ny = (y + dy + height) % height;
                if ((dx || dy) && board[ny * width + nx] > 0) {
                    neighbors++;
                }
            }
        }
        if (age > 0) {
            if (survive.includes(neighbors)) {
                return Math.min(age + 1, 65536);
            }
            return -1;
        }
        if (birth.includes(neighbors)) {
            return 1;
        }
        return Math.max(age - Number(age < 0), -65535);
    });
}
