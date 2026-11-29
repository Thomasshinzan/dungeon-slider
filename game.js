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
    const logEl = document.getElementById('log');
    const restartBtn = document.getElementById('restart-btn');

    magicSystem = new MagicSystem();

    function log(msg) {
        logEl.innerHTML += `<br>${msg}`;
        logEl.scrollTop = logEl.scrollHeight;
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
        const value = count * player.lv;

        // タイルを消した数だけMPが溜まる
        magicSystem.gainMp(count);

        if (type === '⚔️') {
            const killPower = count + Math.floor((player.swordLv - 1) * 1.5);
            let killed = 0;
            for (let i = 0; i < killPower; i++) {
                if (removeEnemyLayer()) killed++;
            }
            log(`⚔️ 攻撃！ 敵を ${killed} ダメージ分 排除！ (MP +${count})`);
        } else if (type === '🛡️') {
            const shieldPower = count + Math.floor((player.shieldLv - 1) * 1.5);
            player.def += shieldPower;
            log(`🛡️ 防御力アップ (+${shieldPower}) (MP +${count})`);
        } else if (type === '🪙') {
            player.gold += value * 10;
            log(`🪙 ゴールド獲得 (+${value * 10}) (MP +${count})`);
        } else if (type === '🧪') {
            const healAmount = value * 3;
            player.hp = Math.min(player.maxHp, player.hp + healAmount);
            log(`🧪 回復 (+${healAmount}) (MP +${count})`);
        } 
        // ※ モンスタータイル（💀, ☠️, 👹, 🐉）を誤ってなぞって消した場合のペナルティ処理は削除しました

        updateStatus();
        evaluateBoardEnemies();
        checkGameOver();
    }

    puzzle = new MatchPuzzle(boardEl, 6, 6, generateTile, handleMatch);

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
        logEl.innerHTML = 'ゲーム開始！戦略を練ってダンジョンを攻略しよう！';
        puzzle.setDisabled(false);
        puzzle.init();
        updateStatus();
    }

    function removeEnemyLayer() {
        for (let r = 0; r < puzzle.rows; r++) {
            for (let c = 0; c < puzzle.cols; c++) {
                if (puzzle.board[r][c] === '🐉') {
                    puzzle.board[r][c] = '👹';
                    log(`🐉 最上位ドラゴンの装甲を大きく剥ぎ取った！（残り耐久3）`);
                    return true;
                }
            }
        }
        for (let r = 0; r < puzzle.rows; r++) {
            for (let c = 0; c < puzzle.cols; c++) {
                if (puzzle.board[r][c] === '👹') {
                    puzzle.board[r][c] = '☠️';
                    log(`👹 最凶ボスの装甲を破壊した！（残り耐久2）`);
                    return true;
                }
            }
        }
        for (let r = 0; r < puzzle.rows; r++) {
            for (let c = 0; c < puzzle.cols; c++) {
                if (puzzle.board[r][c] === '☠️') {
                    puzzle.board[r][c] = '💀';
                    log(`☠️ 強敵の装甲を剥ぎ取った！（残り耐久1）`);
                    return true;
                }
            }
        }
        for (let r = 0; r < puzzle.rows; r++) {
            for (let c = 0; c < puzzle.cols; c++) {
                if (puzzle.board[r][c] === '💀') {
                    puzzle.board[r][c] = null;
                    onEnemyDefeated();
                    return true;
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
        }
    });

    buyShieldBtn.addEventListener('click', () => {
        if (player.gold >= player.shieldCost && !isGameOver) {
            player.gold -= player.shieldCost;
            player.shieldLv++;
            player.shieldCost = Math.floor(player.shieldCost * 1.4);
            log(`🛡️ 盾が Lv.${player.shieldLv} に強化された！`);
            updateStatus();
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
        }
    });

    restartBtn.addEventListener('click', () => {
        // 確認ダイアログを表示
        if (confirm('ゲームをやり直しますか？（現在の進行状況はリセットされます）')) {
            initGame();
        }
    });
    
    initGame();
});
