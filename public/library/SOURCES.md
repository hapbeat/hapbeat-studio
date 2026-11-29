# テンプレートのクリップの出どころ

Studio が作業フォルダの `clips/template/` に入れるクリップの一覧です。

## 分類

| フォルダ | 本数 | 中身 |
|---|---|---|
| `sine-tones/` | 10 | 手元で試す汎用のトーン。20〜200 Hz の正弦波 |
| `impact/` | 27 | 衝撃・打撃 |
| `hand-ui/` | 14 | 手と UI の操作 |
| `shot-charge/` | 18 | 発射とチャージ |
| `loop/` | 10 | 連続・ループ |
| `creature/` | 10 | 生き物・気配 |
| `showcase-kit/` | 18 | SDK の Showcase のクリップ |

## タグ

クリップには、使っているデモ（`fps` `boxing` `energy-duel` `hand-demo` `safety-mill` `trex` `gloveball` `showcase`）、位置（`neck` `wrist`）、性質（`loop` `stereo` `sine` `tone`）、出どころのタグが付いています。

出どころのタグは `generated`（Hapbeat が生成）、`cc0`、`cc-by` の 3 つです。これらのタグで絞ると、出どころの確かなクリップだけを選べます。

## 出どころの書き方と、使ってよい条件

- **Hapbeat が生成**: スクリプトやツールで作った波形です。このリポジトリの [MIT License](../../LICENSE) で使えます。
- **〈素材の名前・作者〉（ライセンス）を加工**: 元の素材の条件に従います。下の表に、クリップごとに書いています。
- **Hapbeat が触覚用に作成・編集**: Hapbeat が持つ権利の範囲で、MIT License と同じ条件で使えます。第三者の権利を含まないことは保証しません。

権利についてお気づきの点があれば、Issue または GitHub の連絡先までお知らせください。確認のうえ、差し替え・削除・表記の追記を行います。クリップを外す時は、同じ分類・同じ名前で代わりの波形を出し、CHANGELOG でお知らせします。

## 出どころ

### `sine-tones/`

| クリップ | 出どころ |
|---|---|
| すべて | Hapbeat が生成（`scripts/gen-sine-tones.py`） |

### `impact/`

| クリップ | 出どころ |
|---|---|
| `guard_arm_b` `body_soft` `glove_hard` `hit_heavy` `hit_light` `block_thud` `slash` | Hapbeat が生成 |
| `wall_bump` `heavy_step_a` `heavy_step_b` | Hapbeat が生成（`scripts/gen-synth-clips.py`） |
| `punch_glove` | [aidansamuel, Punching Bag](https://freesound.org/people/aidansamuel/sounds/540131/)（CC0）の強弱を、60 Hz に載せたもの |
| `shield_block` `shield_break` `shield_break_neck` | [Kenney, Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds)（CC0）を加工 |
| 上記以外 | Hapbeat が触覚用に作成・編集 |

### `hand-ui/`

| クリップ | 出どころ |
|---|---|
| `ui_button` `engage` `step_done` `finish` `notify_stereo` `kill_confirm` `beat_pulse` `reload_click` | Hapbeat が生成 |
| 上記以外 | Hapbeat が触覚用に作成・編集 |

### `shot-charge/`

| クリップ | 出どころ |
|---|---|
| `shot_recoil` `charge_loop` | Hapbeat が生成 |
| `gunshot_1` `gunshot_2` `gunshot_3` `gunshot_4` `gunshot_5` `gunshot_6` | Hapbeat が生成（`scripts/gen-synth-clips.py`） |
| `charge_sweep` `charge_hold` | [Kenney, Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds)（CC0）を加工 |
| 上記以外 | Hapbeat が触覚用に作成・編集 |

### `loop/`

| クリップ | 出どころ |
|---|---|
| `rub` `brush_loop` `feed_loop` `jetpack_loop` `maze_loop` | Hapbeat が生成 |
| `scratch` `rub_b` `rub_c` | [OtoLogic](https://otologic.jp/) の効果音（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を加工 |
| 上記以外 | Hapbeat が触覚用に作成・編集 |

### `creature/`

| クリップ | 出どころ |
|---|---|
| `breath_a` `breath_b` `breath_long` `heartbeat` `ghost_left_to_right` `ghost_right_to_left` | Hapbeat が生成 |
| `heartbeat_low` `heartbeat_high` | Hapbeat が生成（`scripts/gen-synth-clips.py`） |
| `bite_a` `bite_b` | [ProductionNow, Eating Juicy Meat](https://freesound.org/people/ProductionNow/sounds/234237/)（CC0）を加工 |

### `showcase-kit/`

| クリップ | 出どころ |
|---|---|
| `z3_hook_loop` `z4_stream_loop` `z5_charge_loop` | Hapbeat が生成 |
| `z5_shot_light` `z5_shot_heavy` `z5_tar_hit_heavy` `z2_door_rattle` | Hapbeat が生成（`scripts/gen-synth-clips.py`） |
| `z2_door_close` `z2_door_open` | [Rubberduck, 100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)（CC0）を加工 |
| 上記以外 | Hapbeat が触覚用に作成・編集 |

## クリップを足すとき

出どころを確かめてから `scripts/library-clips.json` に足し（分類・名前・元のファイル）、次を順に実行します。

```bash
node scripts/sync-library-clips.mjs --workspace <hapbeat-sdk-workspace>
```

```bash
npm run strip:wav-meta
```

そのあと `public/library/metadata.tsv` に行（説明・タグ・event_id）を足し、一覧を作り直します。

```bash
npm run gen:library
```

数値から合成するクリップは、`scripts/synth-clips.json` にレシピを足し、波形を作ります。

```bash
npm run gen:synth-clips
```

そのあと `public/library/metadata.tsv` に行を足し、一覧を作り直します。

```bash
npm run gen:library
```
