/**
 * スリーマッチ（一筆書き）パズルのシステムを管理する独立クラス
 */
class MatchPuzzle {
    constructor(containerEl, cols = 6, rows = 6, tileGenerator, onMatchCallback, onShuffleCallback, onPathChangeCallback, onTurnEndCallback) {
        this.containerEl = containerEl;
        this.cols = cols;
        this.rows = rows;
        this.tileGenerator = tileGenerator;
        this.onMatchCallback = onMatchCallback;
        this.onShuffleCallback = onShuffleCallback;
        this.onPathChangeCallback = onPathChangeCallback;
        this.onTurnEndCallback = onTurnEndCallback;

        this.board = [];
        this.isDragging = false;
        this.selectedPath = [];
        this.enabled = true;
        this.animating = false;
        this.clearMs = 160;
        this.fallMs = 280;

        this._initEvents();
    }

    _sleep(ms) {
        return new Promise(res => setTimeout(res, ms));
    }

    _tileEl(r, c) {
        return this.containerEl.children[r * this.cols + c] || null;
    }

    init() {
        this.shuffleBoard();
    }

    // 盤面を新しくランダムに生成・シャッフルする
    shuffleBoard() {
        this.board = [];
        for (let r = 0; r < this.rows; r++) {
            let row = [];
            for (let c = 0; c < this.cols; c++) {
                row.push(this.tileGenerator());
            }
            this.board.push(row);
        }
        this.selectedPath = [];
        this.enabled = true;
        this.render();
        // 出現ポップ（少しずつずらして表示）
        const divs = this.containerEl.children;
        for (let i = 0; i < divs.length; i++) {
            divs[i].style.animationDelay = `${i * 10}ms`;
            divs[i].classList.add('tile-spawn');
        }
        setTimeout(() => {
            for (let i = 0; i < divs.length; i++) {
                divs[i].classList.remove('tile-spawn');
                divs[i].style.animationDelay = '';
            }
        }, this.fallMs + divs.length * 10 + 60);
    }

    render(anim = null) {
        this.containerEl.innerHTML = '';
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const tileDiv = document.createElement('div');
                tileDiv.className = 'tile';
                tileDiv.dataset.row = r;
                tileDiv.dataset.col = c;
                tileDiv.textContent = this.board[r][c] || '';

                if (this.selectedPath.some(p => p.r === r && p.c === c)) {
                    tileDiv.classList.add('selected');
                }

                this.containerEl.appendChild(tileDiv);
            }
        }

        // 落下アニメーション：最終位置に描画してから開始位置へずらし、transitionで滑らせる
        if (anim && (anim.moves.size > 0 || anim.spawns.size > 0)) {
            const divs = this.containerEl.children;
            if (divs.length > 0) {
                const pitch = divs.length > this.cols
                    ? (divs[this.cols].offsetTop - divs[0].offsetTop)
                    : (divs[0].offsetHeight || 52) + 6;
                const staged = [];
                for (let r = 0; r < this.rows; r++) {
                    for (let c = 0; c < this.cols; c++) {
                        const key = `${r},${c}`;
                        let d = 0;
                        let isSpawn = false;
                        if (anim.moves.has(key)) d = anim.moves.get(key);
                        else if (anim.spawns.has(key)) { d = anim.spawns.get(key); isSpawn = true; }
                        if (d > 0) {
                            const el = divs[r * this.cols + c];
                            if (!el) continue;
                            el.style.transform = `translateY(${-d * pitch}px)`;
                            if (isSpawn) el.style.opacity = '0.3';
                            staged.push(el);
                        }
                    }
                }
                if (staged.length > 0) {
                    void this.containerEl.offsetWidth; // リフロー確定
                    staged.forEach(el => {
                        el.classList.add('fall-anim');
                        el.style.transform = '';
                        el.style.opacity = '';
                    });
                    setTimeout(() => staged.forEach(el => el.classList.remove('fall-anim')), this.fallMs + 60);
                }
            }
        }
    }

    _initEvents() {
        this.containerEl.addEventListener('pointerdown', e => {
            if (!this.enabled || this.animating) return;
            const tile = e.target.closest('.tile');
            if (!tile) return;
            this.isDragging = true;
            this.selectedPath = [{ r: parseInt(tile.dataset.row), c: parseInt(tile.dataset.col) }];
            this.render();
            this._notifyPathChange();
        });

        this.containerEl.addEventListener('pointermove', e => {
            if (!this.isDragging || !this.enabled || this.animating) return;
            const target = document.elementFromPoint(e.clientX, e.clientY);
            const tile = target ? target.closest('.tile') : null;
            if (!tile) return;

            const r = parseInt(tile.dataset.row);
            const c = parseInt(tile.dataset.col);
            const last = this.selectedPath[this.selectedPath.length - 1];

            if (last && (last.r !== r || last.c !== c)) {
                const isAdjacent = Math.abs(last.r - r) <= 1 && Math.abs(last.c - c) <= 1;
                const typeMatches = this.board[r][c] === this.board[this.selectedPath[0].r][this.selectedPath[0].c];
                
                const index = this.selectedPath.findIndex(p => p.r === r && p.c === c);
                if (index !== -1) {
                    this.selectedPath = this.selectedPath.slice(0, index + 1);
                    this.render();
                    this._notifyPathChange();
                    return;
                }

                if (isAdjacent && typeMatches) {
                    this.selectedPath.push({ r, c });
                    this.render();
                    this._notifyPathChange();
                }
            }
        });

        window.addEventListener('pointerup', () => {
            if (!this.isDragging || !this.enabled) return;
            this.isDragging = false;
            this._processTurn();
        });
    }

    _notifyPathChange() {
        if (!this.onPathChangeCallback) return;
        if (this.selectedPath.length === 0) {
            this.onPathChangeCallback([], null, 0);
            return;
        }
        const first = this.selectedPath[0];
        this.onPathChangeCallback(this.selectedPath, this.board[first.r][first.c], this.selectedPath.length);
    }

    async _processTurn() {
        if (this.onPathChangeCallback) this.onPathChangeCallback([], null, 0);
        if (this.selectedPath.length >= 3) {
            const path = [...this.selectedPath];
            const type = this.board[path[0].r][path[0].c];
            const count = path.length;

            if (this.onMatchCallback) {
                this.onMatchCallback(type, count);
            }

            // 消去アニメーション（縮みながらフェードアウト）
            this.animating = true;
            this.selectedPath = [];
            path.forEach(p => {
                const el = this._tileEl(p.r, p.c);
                if (el) el.classList.add('clearing');
            });
            await this._sleep(this.clearMs);

            path.forEach(p => {
                this.board[p.r][p.c] = null;
            });

            const anim = this.fallAndRefill();
            this.render(anim);
            await this._sleep(this.fallMs);
            this.animating = false;
            if (this.onTurnEndCallback) this.onTurnEndCallback();
            return;
        }
        this.selectedPath = [];
        this.render();
        if (this.onTurnEndCallback) this.onTurnEndCallback();
    }

    // 落下と補充を行い、アニメーション用の移動データ {moves, spawns} を返す
    // moves: "r,c" -> 落下したセル数 / spawns: "r,c" -> 出現タイルの落下距離（セル数）
    fallAndRefill() {
        const moves = new Map();
        const spawns = new Map();
        for (let c = 0; c < this.cols; c++) {
            let emptyRow = this.rows - 1;
            for (let r = this.rows - 1; r >= 0; r--) {
                if (this.board[r][c] !== null) {
                    if (emptyRow !== r) {
                        this.board[emptyRow][c] = this.board[r][c];
                        this.board[r][c] = null;
                        moves.set(`${emptyRow},${c}`, emptyRow - r);
                    }
                    emptyRow--;
                }
            }
            const spawnCount = emptyRow + 1;
            for (let r = emptyRow; r >= 0; r--) {
                this.board[r][c] = this.tileGenerator();
                spawns.set(`${r},${c}`, spawnCount);
            }
        }
        return { moves, spawns };
    }

    setDisabled(disabled) {
        this.enabled = !disabled;
        if (disabled) {
            this.selectedPath = [];
            this.render();
        }
    }
}
