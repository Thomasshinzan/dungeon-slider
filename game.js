let player = {};
let isGameOver = false;
let puzzle = null;
let magicSystem = null;
let highScore = localStorage.getItem('dungeon_raid_highscore') || 0;

window.addEventListener('DOMContentLoaded', () => {
    const boardEl = document.getElementById('board');
    const hpEl = document.getElementById('hp');
    const maxHpEl = document.getElementById('max-hp');
    const lvTextEl = document.getElementById('lv-text');
    const mpEl = document.getElementById('mp');
    const maxMpEl = document.getElementById('max-mp');
    const defEl = document.getElementById('def');
    const goldEl = document.getElementById('gold');
    const scoreEl = document.getElementById('score');
    const highScoreEl = document.getElementById('high-score');
    const swordLvEl = document.getElementById('sword-lv');
    const shieldLvEl = document.getElementById('shield-lv');
    const swordCostEl = document.getElementById('sword-cost');
    const shieldCostEl = document.getElementById('shield-cost');
    const buySwordBtn = document.getElementById('buy-sword');
    const buyShieldBtn = document.getElementById('buy-shield');
    const shuffleBtn = document.getElementById('shuffle-btn');
    const magicBtn = document.getElementById('magic-btn');
    const magicModal = document.getElementById('magic-modal');
    const magicListEl = document.getElementById('magic-list');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const restartBtn = document.getElementById('restart-btn');
    const stageEl = document.getElementById('stage');
    const previewEl = document.getElementById('preview');

    magicSystem = new MagicSystem();

    // ===== 演出ヘルパー（#stage 内にオーバーレイを出す） =====
    function spawnFloat(anchorEl, text, cls) {
        if (!anchorEl || !stageEl) return;
        const d = document.createElement('div');
        d.className = `float-text ${cls}`;
        d.textContent = text;
        d.style.left = `${anchorEl.offsetLeft + anchorEl.offsetWidth / 2}px`;
        d.style.top = `${anchorEl.offsetTop + anchorEl.offsetHeight / 2}px`;
        stageEl.appendChild(d);
        setTimeout(() => d.remove(), 950);
    }

    function flashTile(r, c) {
        const el = boardEl.children[r * puzzle.cols + c];
        if (!el || !stageEl) return;
        const d = document.createElement('div');
        d.className = 'hit-flash';
        d.style.left = `${el.offsetLeft}px`;
        d.style.top = `${el.offsetTop}px`;
        d.style.width = `${el.offsetWidth}px`;
        d.style.height = `${el.offsetHeight}px`;
        stageEl.appendChild(d);
        setTimeout(() => d.remove(), 400);
        return el;
    }

    const hpItemEl = () => hpEl.closest('.status-item');
    const goldItemEl = () => goldEl.closest('.status-item');
    const defItemEl = () => defEl.closest('.status-item');

    // ===== チェーンボーナス＆効果計算（プレビューと実処理で共用） =====
    // 3個 ×1.0 / 4個 ×1.2 / 5個 ×1.5 / 6個 ×1.9 / 7個 ×2.4 / 8個 ×3.0（長く繋ぐほど加速）
    function chainMultiplier(count) {
        if (count < 4) return 1;
        return 1 + 0.1 * ((count - 2) * (count - 1) / 2 - 1);
    }

    function calcEffect(type, count) {
        const mult = chainMultiplier(count);
        switch (type) {
            case '⚔️': return { amount: Math.floor((count + Math.floor((player.swordLv - 1) * 1.5)) * mult + 1e-9), mult };
            case '🛡️': return { amount: Math.floor((count + Math.floor((player.shieldLv - 1) * 1.5)) * mult + 1e-9), mult };
            case '🪙': return { amount: Math.floor(count * player.lv * 10 * mult + 1e-9), mult };
            case '🧪': return { amount: Math.floor(count * player.lv * 3 * mult + 1e-9), mult };
            default: return { amount: 0, mult };
        }
    }

    // ===== なぞり中の効果プレビュー =====
    function describeEffect(type, count) {
        if (!type || count === 0) return '';
        if (count < 3) return `${type} ×${count}（あと${3 - count}つで発動）`;
        const { amount, mult } = calcEffect(type, count);
        const bonus = mult > 1 ? ` (×${mult.toFixed(1)}ボーナス)` : '';
        switch (type) {
            case '⚔️': return `⚔️ ×${count} → 敵に ${amount} ダメージ${bonus} (MP+${count})`;
            case '🛡️': return `🛡️ ×${count} → DEF +${amount}${bonus} (MP+${count})`;
            case '🪙': return `🪙 ×${count} → +${amount}G${bonus} (MP+${count})`;
            case '🧪': return `🧪 ×${count} → HP +${amount}${bonus} (MP+${count})`;
            default: return `${type} ×${count} → 消えるだけ（報酬なし）`;
        }
    }

    function onPathChange(path, type, count) {
        if (count > 0) {
            previewEl.classList.remove('ticker');
            previewEl.textContent = describeEffect(type, count);
        } else {
            showTicker();
        }
    }

    // ===== オートセーブ =====
    const SAVE_KEY = 'dungeon_slider_save_v1';
    const BOARD_SIZE = 7;

    function saveGame() {
        if (isGameOver || !puzzle) return;
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify({
                v: 2,
                player: player,
                mp: magicSystem.mp,
                maxMp: magicSystem.maxMp,
                board: puzzle.board
            }));
        } catch (e) { /* 保存失敗は無視 */ }
    }

    function loadSave() {
        try {
            const s = JSON.parse(localStorage.getItem(SAVE_KEY));
            if (!s || s.v !== 2 || !s.player || typeof s.player.hp !== 'number') return null;
            if (!Array.isArray(s.board) || s.board.length !== BOARD_SIZE) return null;
            if (s.board.some(row => !Array.isArray(row) || row.length !== BOARD_SIZE)) return null;
            return s;
        } catch (e) { return null; }
    }

    // ログ欄は廃止し、最新メッセージをプレビュー行に1行だけ表示する
    let lastLogText = '';
    function stripHtml(s) {
        return s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '');
    }
    function showTicker() {
        previewEl.textContent = lastLogText;
        previewEl.classList.add('ticker');
    }
    function log(msg) {
        lastLogText = stripHtml(msg);
        if (!puzzle || puzzle.selectedPath.length === 0) {
            showTicker();
        }
    }

    function generateTile() {
        const rand = Math.random();
        
        if (player.totalKills >= 70 && rand < 0.05) {
            return '🐉'; // 第4段階の最上位モンスター（耐久4）
        }
        if (player.totalKills >= 40 && rand < 0.08) {
            return '👹'; // 第3段階の最凶ボス（耐久3）
        }
        if (player.totalKills >= 15 && rand < 0.14) {
            return '☠️'; // 第2段階の強敵（耐久2）
        }
        
        if (rand < 0.35) return '⚔️';
        if (rand < 0.52) return '🛡️';
        if (rand < 0.69) return '🪙';
        if (rand < 0.83) return '🧪';
        return '💀';
    }

    function calculateScore() {
        return (player.gold) + (player.totalKills * 100) + ((player.lv - 1) * 500);
    }

    function handleMatch(type, count) {
        // タイルを消した数だけMPが溜まる
        magicSystem.gainMp(count);

        if (type === '⚔️') {
            const killPower = calcEffect(type, count).amount;
            let killed = 0;
            for (let i = 0; i < killPower; i++) {
                if (removeEnemyLayer()) killed++;
            }
            log(`⚔️ 攻撃！ 敵を ${killed} ダメージ分 排除！ (MP +${count})`);
        } else if (type === '🛡️') {
            const shieldPower = calcEffect(type, count).amount;
            player.def += shieldPower;
            spawnFloat(defItemEl(), `DEF+${shieldPower}`, 'ft-def');
            log(`🛡️ 防御力アップ (+${shieldPower}) (MP +${count})`);
        } else if (type === '🪙') {
            const goldGain = calcEffect(type, count).amount;
            player.gold += goldGain;
            spawnFloat(goldItemEl(), `+${goldGain}G`, 'ft-gold');
            log(`🪙 ゴールド獲得 (+${goldGain}) (MP +${count})`);
        } else if (type === '🧪') {
            const healAmount = calcEffect(type, count).amount;
            const before = player.hp;
            player.hp = Math.min(player.maxHp, player.hp + healAmount);
            const gained = player.hp - before;
            if (gained > 0) spawnFloat(hpItemEl(), `+${gained}`, 'ft-heal');
            log(`🧪 回復 (+${healAmount}) (MP +${count})`);
        }
        // ※ モンスタータイル（💀, ☠️, 👹, 🐉）を誤ってなぞって消した場合のペナルティ処理は削除しました

        updateStatus();
        evaluateBoardEnemies();
        checkGameOver();
    }

    puzzle = new MatchPuzzle(boardEl, BOARD_SIZE, BOARD_SIZE, generateTile, handleMatch, null, onPathChange, () => { showTicker(); saveGame(); });

    function initGame() {
        player = {
            hp: 30,
            maxHp: 30,
            def: 0,
            gold: 0,
            lv: 1,
            swordLv: 1,
            shieldLv: 1,
            swordCost: 50,
            shieldCost: 50,
            totalKills: 0,
            nextLevelKills: 20
        };
        magicSystem.reset();
        isGameOver = false;
        log('ゲーム開始！戦略を練ってダンジョンを攻略しよう！');
        puzzle.setDisabled(false);
        puzzle.init();
        updateStatus();
        saveGame();
    }

    function removeEnemyLayer() {
        // 上位ティアから順に探し、最初に見つけた敵を1段弱体化させる
        const tiers = [
            { from: '🐉', to: '👹', msg: `🐉 最上位ドラゴンの装甲を大きく剥ぎ取った！（残り耐久3）` },
            { from: '👹', to: '☠️', msg: `👹 最凶ボスの装甲を破壊した！（残り耐久2）` },
            { from: '☠️', to: '💀', msg: `☠️ 強敵の装甲を剥ぎ取った！（残り耐久1）` },
            { from: '💀', to: null, msg: null }
        ];
        for (const tier of tiers) {
            for (let r = 0; r < puzzle.rows; r++) {
                for (let c = 0; c < puzzle.cols; c++) {
                    if (puzzle.board[r][c] === tier.from) {
                        puzzle.board[r][c] = tier.to;
                        const el = flashTile(r, c);
                        if (tier.to === null) {
                            spawnFloat(el, '撃破！', 'ft-kill');
                            onEnemyDefeated();
                        } else {
                            log(tier.msg);
                        }
                        return true;
                    }
                }
            }
        }
        return false;
    }

    function onEnemyDefeated() {
        player.totalKills++;

        if (player.totalKills >= player.nextLevelKills) {
            player.lv++;
            player.maxHp += 10;
            player.hp = player.maxHp;
            magicSystem.onLevelUp();
            player.nextLevelKills += player.lv * 25;
            spawnFloat(boardEl, 'LEVEL UP!', 'ft-levelup');
            log(`✨ <b>LEVEL UP! Lv.${player.lv} になった！ 全回復！ 最大MP増加！</b>`);
        }
    }

    function evaluateBoardEnemies() {
        let skulls = 0;
        let strongSkulls = 0;
        let bossSkulls = 0;
        let dragonSkulls = 0;

        for (let r = 0; r < puzzle.rows; r++) {
            for (let c = 0; c < puzzle.cols; c++) {
                if (puzzle.board[r][c] === '💀') skulls++;
                if (puzzle.board[r][c] === '☠️') strongSkulls++;
                if (puzzle.board[r][c] === '👹') bossSkulls++;
                if (puzzle.board[r][c] === '🐉') dragonSkulls++;
            }
        }

        let rawDamage = skulls + (strongSkulls * 2) + (bossSkulls * 4) + (dragonSkulls * player.lv);

        if (rawDamage > 0) {
            const depthThreat = Math.floor(player.totalKills / 25);
            rawDamage += depthThreat;

            let absorbed = Math.min(player.def, rawDamage);
            player.def -= absorbed;
            let damage = rawDamage - absorbed;

            if (damage > 0) {
                player.hp -= damage;
                spawnFloat(hpItemEl(), `-${damage}`, 'ft-damage');
                log(`⚠️ 盤面のモンスターから猛攻！ (深層補正+${depthThreat}) 防御${absorbed}吸収 / HPに ${damage} ダメージ！`);
            } else {
                log(`🛡️ 盤面のモンスターの攻撃を防御力(${absorbed})で防いだ！`);
            }
            updateStatus();
        }
    }

    function updateStatus() {
        hpEl.textContent = Math.max(0, player.hp);
        maxHpEl.textContent = player.maxHp;
        lvTextEl.textContent = `Lv.${player.lv}`;
        mpEl.textContent = magicSystem.mp;
        maxMpEl.textContent = magicSystem.maxMp;
        defEl.textContent = player.def;
        goldEl.textContent = player.gold;
        
        const currentScore = calculateScore();
        scoreEl.textContent = currentScore;
        highScoreEl.textContent = highScore;

        swordLvEl.textContent = player.swordLv;
        shieldLvEl.textContent = player.shieldLv;
        swordCostEl.textContent = player.swordCost;
        shieldCostEl.textContent = player.shieldCost;

        buySwordBtn.disabled = player.gold < player.swordCost || isGameOver;
        buyShieldBtn.disabled = player.gold < player.shieldCost || isGameOver;
        shuffleBtn.disabled = isGameOver;
        magicBtn.disabled = isGameOver;
    }

    function checkGameOver() {
        if (player.hp <= 0) {
            isGameOver = true;
            try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 無視 */ }
            const finalScore = calculateScore();
            
            if (finalScore > highScore) {
                highScore = finalScore;
                localStorage.setItem('dungeon_raid_highscore', highScore);
                log(`🏆 <b>新記録達成！ハイスコア更新: ${highScore}点！</b>`);
            }

            log(`<b>GAME OVER... 力尽きてしまった。<br>最終スコア: ${finalScore}点 (討伐数: ${player.totalKills}体)</b>`);
            puzzle.setDisabled(true);
            updateStatus();
        }
    }

    // 魔法一覧モーダルを開く
    magicBtn.addEventListener('click', () => {
        if (isGameOver) return;
        renderMagicList();
        magicModal.style.display = 'flex';
    });

    closeModalBtn.addEventListener('click', () => {
        magicModal.style.display = 'none';
    });

    function renderMagicList() {
        magicListEl.innerHTML = '';
        magicSystem.spells.forEach(spell => {
            const isUnlocked = player.lv >= spell.requiredLv;
            const item = document.createElement('div');
            item.className = 'magic-item';
            
            const canUse = isUnlocked && magicSystem.mp >= spell.cost;
            item.style.opacity = canUse ? '1' : '0.4';

            let rightInfo = '';
            if (!isUnlocked) {
                rightInfo = `<span style="color:#e74c3c;">(Lv.${spell.requiredLv}必要)</span>`;
            } else {
                rightInfo = `MP:${spell.cost}`;
            }

            item.innerHTML = `
                <div>
                    <strong>${spell.name}(Lv.${spell.requiredLv})</strong> <span style="font-size:0.7rem; color:#888;">[${spell.nameText}]</span><br>
                    <span style="font-size:0.65rem; color:#aaa;">${spell.desc}</span>
                </div>
                <div style="font-weight:bold; font-size:0.75rem; color: ${canUse ? '#f1c40f' : '#aaa'};">
                    ${rightInfo}
                </div>
            `;

            if (canUse) {
                item.addEventListener('click', () => {
                    if (magicSystem.consumeMp(spell.cost)) {
                        const resultCount = spell.effect(puzzle, player);

                        if (resultCount > 0) {
                            if (spell.id === 'potion_to_sword') {
                                log(`✨ 錬剣術発動！ ${resultCount}個のポーションを剣に変化させた！`);
                            } else if (spell.id === 'skull_to_coin') {
                                log(`✨ ドクロ浄化発動！ ${resultCount}体のドクロをコインに変化させた！`);
                            } else if (spell.id === 'golden_armor') {
                                log(`✨ Golden Armor発動！ 所持金の10分の1(${resultCount})をDEFに変換した！`);
                            }

                            puzzle.render();
                            checkGameOver();
                            saveGame();
                        } else {
                            magicSystem.mp += spell.cost;
                            log(`⚠️ 条件を満たしていないため不発に終わった（MPは消費されません）`);
                        }

                        updateStatus();
                        magicModal.style.display = 'none';
                    }
                });
            }
            magicListEl.appendChild(item);
        });
    }

    buySwordBtn.addEventListener('click', () => {
        if (player.gold >= player.swordCost && !isGameOver) {
            player.gold -= player.swordCost;
            player.swordLv++;
            player.swordCost = Math.floor(player.swordCost * 1.4);
            log(`⚔️ 剣が Lv.${player.swordLv} に強化された！`);
            updateStatus();
            saveGame();
        }
    });

    buyShieldBtn.addEventListener('click', () => {
        if (player.gold >= player.shieldCost && !isGameOver) {
            player.gold -= player.shieldCost;
            player.shieldLv++;
            player.shieldCost = Math.floor(player.shieldCost * 1.4);
            log(`🛡️ 盾が Lv.${player.shieldLv} に強化された！`);
            updateStatus();
            saveGame();
        }
    });

    shuffleBtn.addEventListener('click', () => {
        if (!isGameOver) {
            const damage = Math.floor(player.hp / 2);
            player.hp -= damage;
            log(`⚠️ 盤面をシャッフルした！代償として HPが ${damage} 減少した！`);
            
            puzzle.shuffleBoard();
            evaluateBoardEnemies();

            updateStatus();
            checkGameOver();
            saveGame();
        }
    });

    restartBtn.addEventListener('click', () => {
        // 確認ダイアログを表示
        if (confirm('ゲームをやり直しますか？（現在の進行状況はリセットされます）')) {
            initGame();
        }
    });

    // 起動：セーブがあれば復元、なければ新規開始
    const existingSave = loadSave();
    if (existingSave) {
        player = existingSave.player;
        magicSystem.mp = existingSave.mp;
        magicSystem.maxMp = existingSave.maxMp;
        isGameOver = false;
        puzzle.board = existingSave.board;
        puzzle.selectedPath = [];
        puzzle.enabled = true;
        puzzle.render();
        updateStatus();
        log('セーブデータから再開した！');
    } else {
        initGame();
    }
});
