/**
 * 魔法システムおよび個別魔法の効果を管理するクラス
 */
class MagicSystem {
    constructor() {
        this.mp = 0;
        this.maxMp = 20;

        // 魔法の一覧（requiredLv で習得レベルを管理）
        this.spells = [
            {
                id: 'potion_to_sword',
                name: '🧪→⚔️',
                nameText: '錬剣術',
                requiredLv: 2,
                cost: 10,
                desc: 'ポーションをすべて剣に変える',
                effect: (puzzle, player) => {
                    let count = 0;
                    for (let r = 0; r < puzzle.rows; r++) {
                        for (let c = 0; c < puzzle.cols; c++) {
                            if (puzzle.board[r][c] === '🧪') {
                                puzzle.board[r][c] = '⚔️';
                                count++;
                            }
                        }
                    }
                    return count;
                }
            },
            {
                id: 'skull_to_coin',
                name: '💀→🪙',
                nameText: 'ドクロ浄化',
                requiredLv: 3,
                cost: 20,
                desc: '盤面のドクロをすべてコインに変える（強敵除く）',
                effect: (puzzle, player) => {
                    let count = 0;
                    for (let r = 0; r < puzzle.rows; r++) {
                        for (let c = 0; c < puzzle.cols; c++) {
                            if (puzzle.board[r][c] === '💀') {
                                puzzle.board[r][c] = '🪙';
                                count++;
                            }
                        }
                    }
                    return count;
                }
            },
            {
                id: 'golden_armor',
                name: '🪙🛡️',
                nameText: 'Golden Armor',
                requiredLv: 4,
                cost: 20,
                desc: '所有しているゴールドの10分の1をDEFに変換する',
                effect: (puzzle, player) => {
                    if (player.gold <= 0) {
                        return 0; // ゴールドがない場合は不発
                    }
                    // 所持金の10分の1をDEFに加算（端数切り捨て）
                    const addDef = Math.floor(player.gold / 10);
                    if (addDef <= 0) {
                        return 0; // 変換値が0以下の場合は不発扱いにすることも可能
                    }
                    
                    player.def += addDef;
                    // ※ゴールド全額ではなく、変換した分だけ消費するか、あるいは全額消費するか
                    // ここではご指定の「ゴールドをDEFに変換」のニュアンスに合わせ、変換元を差し引く（あるいは全額没収など）
                    // お好みに応じて調整可能ですが、今回は「変換に使った分（addDef * 10 または全額）を消費」となります。
                    // シンプルに「所持金の10分の1のゴールドを消費して、その分DEFが上がる」仕様にします：
                    const consumedGold = addDef * 10;
                    player.gold -= consumedGold;

                    return addDef; // 増加したDEFの量をログ表示用に返す
                }
            },
            {
                id: 'thunder_fall',
                name: '⚡',
                nameText: 'サンダーフォール',
                requiredLv: 2,
                cost: 15,
                desc: '盤面のモンスター全員に雷撃（威力はLvで上昇）。装甲の厚い敵には効きにくい',
                effect: (puzzle, player, hooks) => {
                    const h = hooks || {};
                    const onKill = h.onKill || (() => {});
                    const onHit = h.onHit || (() => {});
                    const spawnTile = h.spawnTile || (() => '🛡️');
                    // 装甲コスト（game.js の removeEnemyLayer と同じ計算）
                    const armorElite = 2 + Math.floor((player.swordLv - 1) / 2) + Math.floor(player.totalKills / 60);
                    const armorMid = 1 + Math.floor((player.swordLv - 1) / 4) + Math.floor(player.totalKills / 120);
                    const tiers = {
                        '🐉': { to: '👹', cost: armorElite },
                        '👹': { to: '☠️', cost: armorElite },
                        '☠️': { to: '💀', cost: armorMid },
                        '💀': { to: null, cost: 1 }
                    };
                    const power = 4 + (player.lv - 1); // 各モンスターへの威力
                    let damaged = 0;
                    for (let r = 0; r < puzzle.rows; r++) {
                        for (let c = 0; c < puzzle.cols; c++) {
                            let type = puzzle.board[r][c];
                            if (!tiers[type]) continue;
                            let budget = power;
                            let peeled = false;
                            let killed = false;
                            while (tiers[type] && budget >= tiers[type].cost) {
                                budget -= tiers[type].cost;
                                type = tiers[type].to;
                                peeled = true;
                                if (type === null) { killed = true; break; }
                            }
                            if (!peeled) continue;
                            damaged++;
                            if (killed) {
                                puzzle.board[r][c] = spawnTile(); // 倒した跡には新しいタイルが落ちてくる
                                onKill(r, c);
                            } else {
                                puzzle.board[r][c] = type;
                                onHit(r, c);
                            }
                        }
                    }
                    return damaged;
                }
            }
        ];
    }

    gainMp(count) {
        this.mp = Math.min(this.maxMp, this.mp + count);
    }

    onLevelUp() {
        this.maxMp += 2;
        this.mp = this.maxMp;
    }

    consumeMp(cost) {
        if (this.mp >= cost) {
            this.mp -= cost;
            return true;
        }
        return false;
    }

    reset() {
        this.mp = 0;
        this.maxMp = 20;
    }
}
