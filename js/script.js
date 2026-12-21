const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];

document.addEventListener('DOMContentLoaded', () => {
    const cells = Array.from(document.querySelectorAll('.cell'));
    const turnIndicator = document.getElementById('turn-indicator');
    const thinkingIndicator = document.getElementById('thinking-indicator');
    const modal = document.getElementById('modal');
    const modalTitle = document.getElementById('modal-title');
    const modalMessage = document.getElementById('modal-message');
    const scoreElements = {
        player: document.getElementById('player-score'),
        ai: document.getElementById('ai-score'),
        draws: document.getElementById('draw-score'),
        winRate: document.getElementById('win-rate')
    };
    const sounds = Object.fromEntries(
        Object.entries({ move: 'sound-move', win: 'sound-win', draw: 'sound-draw', hover: 'sound-hover' })
            .map(([name, id]) => [name, document.getElementById(id)])
    );

    let board;
    let humanSymbol = 'X';
    let aiSymbol = 'O';
    let currentPlayer;
    let gameActive = true;
    let difficulty = 'easy';
    let moves = [];
    let redoStack = [];
    let aiTimer = null;
    const stats = { player: 0, ai: 0, draws: 0, totalGames: 0 };

    const playSound = (name) => {
        const sound = sounds[name];
        if (!sound) return;
        sound.currentTime = 0;
        sound.play().catch(() => {});
    };

    const winnerLine = (state) => WIN_LINES.find(([a, b, c]) => state[a] && state[a] === state[b] && state[a] === state[c]);
    const isFull = (state) => state.every(Boolean);
    const emptyIndexes = (state) => state.map((value, index) => value ? -1 : index).filter(index => index >= 0);

    const minimax = (state, player, depth = 0) => {
        const line = winnerLine(state);
        if (line) {
            const winner = state[line[0]];
            return { score: winner === aiSymbol ? 10 - depth : depth - 10 };
        }
        const available = emptyIndexes(state);
        if (available.length === 0) return { score: 0 };

        const moves = available.map(index => {
            const next = [...state];
            next[index] = player;
            return minimax(next, player === aiSymbol ? humanSymbol : aiSymbol, depth + 1);
        });
        const score = player === aiSymbol ? Math.max(...moves.map(move => move.score)) : Math.min(...moves.map(move => move.score));
        return { score };
    };

    const chooseAiMove = () => {
        const available = emptyIndexes(board);
        if (!available.length) return null;

        if (difficulty === 'easy') return available[Math.floor(Math.random() * available.length)];
        if (difficulty === 'medium' && Math.random() < 0.35) return available[Math.floor(Math.random() * available.length)];

        const bestMoves = [];
        let bestScore = -Infinity;
        for (const index of available) {
            const next = [...board];
            next[index] = aiSymbol;
            const score = minimax(next, humanSymbol).score;
            if (score > bestScore) {
                bestScore = score;
                bestMoves.length = 0;
                bestMoves.push(index);
            } else if (score === bestScore) {
                bestMoves.push(index);
            }
        }
        return bestMoves[Math.floor(Math.random() * bestMoves.length)];
    };

    const render = () => {
        cells.forEach((cell, index) => {
            cell.className = 'cell';
            cell.disabled = !gameActive || Boolean(board[index]) || currentPlayer !== humanSymbol;
            cell.setAttribute('aria-label', `Cell ${index + 1}${board[index] ? `, ${board[index]}` : ', empty'}`);
        });
        cells.forEach((cell, index) => {
            if (board[index]) cell.classList.add(board[index].toLowerCase());
        });
        turnIndicator.textContent = !gameActive ? 'Game over' : currentPlayer === humanSymbol ? 'Your turn' : 'AI is thinking';
    };

    const finishRound = (line, result, title, message) => {
        gameActive = false;
        currentPlayer = null;
        if (line) line.forEach(index => cells[index].classList.add('winning'));
        stats.totalGames += 1;
        if (result === 'player') stats.player += 1;
        else if (result === 'ai') stats.ai += 1;
        else stats.draws += 1;
        scoreElements.player.textContent = stats.player;
        scoreElements.ai.textContent = stats.ai;
        scoreElements.draws.textContent = stats.draws;
        scoreElements.winRate.textContent = `${Math.round((stats.player / stats.totalGames) * 100)}%`;
        modalTitle.textContent = title;
        modalMessage.textContent = message;
        setTimeout(() => {
            modal.classList.remove('hidden');
            playSound(result === 'draw' ? 'draw' : 'win');
        }, 450);
        render();
    };

    const checkResult = () => {
        const line = winnerLine(board);
        if (line) {
            const winner = board[line[0]];
            finishRound(line, winner === humanSymbol ? 'player' : 'ai', winner === humanSymbol ? 'YOU WIN' : 'AI WINS', winner === humanSymbol ? 'The matrix has been conquered.' : 'The machine takes this round.');
            return true;
        }
        if (isFull(board)) {
            finishRound(null, 'draw', 'DRAW', 'A perfect stalemate.');
            return true;
        }
        return false;
    };

    const placeMove = (index, symbol) => {
        board[index] = symbol;
        moves.push({ index, symbol });
        redoStack = [];
        playSound('move');
        if (!checkResult()) {
            currentPlayer = symbol === 'X' ? 'O' : 'X';
            render();
            if (gameActive && currentPlayer === aiSymbol) makeAiMove();
        }
    };

    const makeAiMove = () => {
        if (!gameActive) return;
        thinkingIndicator.classList.remove('hidden');
        aiTimer = window.setTimeout(() => {
            const index = chooseAiMove();
            thinkingIndicator.classList.add('hidden');
            if (index === null || !gameActive) return;
            placeMove(index, aiSymbol);
        }, 500);
    };

    const handleCellClick = (event) => {
        const index = Number(event.currentTarget.dataset.index);
        if (!gameActive || currentPlayer !== humanSymbol || board[index]) return;
        placeMove(index, humanSymbol);
    };

    const undo = () => {
        if (!gameActive || moves.length === 0) return;
        clearTimeout(aiTimer);
        thinkingIndicator.classList.add('hidden');
        const movesToUndo = moves.length >= 2 && moves.at(-1).symbol === aiSymbol ? 2 : 1;
        for (let i = 0; i < movesToUndo && moves.length; i += 1) {
            const move = moves.pop();
            board[move.index] = null;
            redoStack.push(move);
        }
        gameActive = true;
        currentPlayer = humanSymbol;
        modal.classList.add('hidden');
        render();
    };

    const redo = () => {
        if (!gameActive || redoStack.length === 0) return;
        const first = redoStack.pop();
        board[first.index] = first.symbol;
        moves.push(first);
        if (redoStack.length && redoStack.at(-1).symbol === aiSymbol) {
            const second = redoStack.pop();
            board[second.index] = second.symbol;
            moves.push(second);
            currentPlayer = humanSymbol;
        } else {
            currentPlayer = first.symbol === humanSymbol ? aiSymbol : humanSymbol;
        }
        render();
        if (gameActive && currentPlayer === aiSymbol) makeAiMove();
    };

    const init = () => {
        clearTimeout(aiTimer);
        board = Array(9).fill(null);
        gameActive = true;
        currentPlayer = 'X';
        moves = [];
        redoStack = [];
        modal.classList.add('hidden');
        thinkingIndicator.classList.add('hidden');
        render();
        if (currentPlayer === aiSymbol) makeAiMove();
    };

    cells.forEach(cell => {
        cell.addEventListener('click', handleCellClick);
        cell.addEventListener('mouseenter', () => playSound('hover'));
    });
    document.querySelectorAll('.diff-btn').forEach(button => button.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        difficulty = button.dataset.diff;
    }));
    document.querySelectorAll('.sym-btn').forEach(button => button.addEventListener('click', () => {
        if (moves.length > 0) return;
        document.querySelectorAll('.sym-btn').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        humanSymbol = button.dataset.sym;
        aiSymbol = humanSymbol === 'X' ? 'O' : 'X';
        init();
    }));
    document.getElementById('new-game-btn').addEventListener('click', init);
    document.getElementById('play-again-btn').addEventListener('click', init);
    document.getElementById('undo-btn').addEventListener('click', undo);
    document.getElementById('redo-btn').addEventListener('click', redo);
    document.getElementById('reset-btn').addEventListener('click', () => {
        Object.assign(stats, { player: 0, ai: 0, draws: 0, totalGames: 0 });
        scoreElements.player.textContent = '0';
        scoreElements.ai.textContent = '0';
        scoreElements.draws.textContent = '0';
        scoreElements.winRate.textContent = '0%';
        init();
    });

    document.addEventListener('keydown', event => {
        if (!modal.classList.contains('hidden')) {
            if (event.key === 'Enter') init();
            if (event.key === 'Escape') modal.classList.add('hidden');
            return;
        }
        const indexes = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
        const delta = indexes[event.key];
        if (delta) {
            event.preventDefault();
            cells.forEach(cell => cell.style.boxShadow = '');
            const current = cells.findIndex(cell => document.activeElement === cell);
            const next = Math.min(8, Math.max(0, (current === -1 ? 4 : current) + delta));
            cells[next].focus();
        }
    });

    init();
});
