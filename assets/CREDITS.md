# 素材来源

比赛使用《跑跑卡丁车》皮蛋、棉花糖 C1 和城镇高速公路的三维资产。赛道包含该素材版本的活动广告牌。模型、角色动画、贴图、棉花糖仪表盘、氮气槽和驾驶音效取自 kartemu 的公开导出。美术和角色设计源自 NEXON 的《跑跑卡丁车》。[本次采用的资源版本](https://github.com/denjhang/kartemu/tree/7342bda855d1959e3112753d439b3dcbcbd0ffc9/web)

models.js 封装了模型的 GLB 数据，供本地 HTML 直接读取。route.js 包含赛道中心线和从路面三角网格采样的左右宽度。网页版重新实现了驾驶、漂移、碰撞、对手和比赛计分。渲染使用 Three.js r180。[Three.js](https://threejs.org/)

## 大厅插画

大厅主图和一张三联模式插画由内置 ImageGen 生成。人物头像裁自大厅主图。比赛中使用独立的三维角色模型。

- village.webp 和 dao-avatar.webp 对应城镇高速公路主视觉及头像。
- race.webp、time.webp 和 practice.webp 分别对应竞速、计时和练习插画。

### 大厅主图提示词

Use case: stylized-concept. Create the key art background for an actual widescreen KartRider / Crazyracing Kartrider (跑跑卡丁车) arcade racing game track-selection screen. VERY WIDE 16:9 high-quality game key visual, absolutely no UI, no lettering or watermarks. Adapt the original Nexon cheerful cel-shaded game art, richly detailed illustrated 3D, bright aqua-blue sky with fluffy white clouds, warm hard sunlight, a whimsical clean European village from the Village Boomtown Highway stage: terracotta and lemon rooftops, an elegant square clock tower, leafy green trees, red-and-white racetrack curbing, blue and white barriers, a big winding asphalt road. In the RIGHT HALF ONLY a very large, complete dynamic three-quarter front view of the recognizable blue hooded Dao/皮蛋 driving a fast cobalt-blue racing go-kart with white racing stripes, warm yellow front lamps and black chunky tires with metal rims. Dao is an appealing extremely chibi driver, a big round plain blue hood with two blue side earpieces, a simple broad exposed light peach face, black eyebrows, two simple dark vertical oval eyes, small nose and an impish determined smile. Small white gloved hands on steering wheel. Short and squat blue kart (classic solid/pro style), drifting toward the lower right with wheels turned and some soft smoke and road streaks. The immediate hero vehicle fills x=49%-91% and y=32%-82%, complete all wheels visible so layout can crop bottom 12%. Low dynamic camera, pleasing strong linework with darker outlines and vivid painted highlights, professional promotional key art with a crisp hand-finished print poster quality. The left 40% contains just the environment (mainly forest and open asphalt) with no characters, suitable for later overlaying white type. Composition reads as high-value polished official 2000s Korean kart racer game art. No logos, no typography, no graphic overlays or border, no checkerboard graphics over scene. Full bleed landscape.

### 模式插画提示词

Use case: stylized-concept. A single texture atlas for three game mode cards in a nostalgic Korean Crazyracing KartRider arcade racing game. Portrait 2:3 image; THREE equally tall, full-bleed horizontal landscape artwork strips stacked vertically edge-to-edge, each precisely one third of the canvas height, no gutters, absolutely no text, numbers, words, interface frames, logos or watermark. All three use cohesive very polished cel-shaded 3D toy cartoon illustration, clean strong silhouettes, collectible arcade artwork. Leave the left 35% of each strip relatively quiet and deeply shadowed since text will overlay it later. Top strip: rich deep royal blue and cobalt lighting, on the far right a pair of dramatic crossed waving black-and-white checkered racing flags with beautiful fabric folds, blue speed lines and aqua highlights behind them, diagonal racetrack vibe. Middle strip: on a rich purple and indigo motion backdrop, a large tilted glossy metallic purple and silver analog stopwatch on the RIGHT with white cream face, red needle, violet radial motion streaks, fun chibi mechanical object. Bottom strip: lush dark teal and aqua green glossy racetrack on the RIGHT with two orange and white traffic cones, one big and one small, staggered on asphalt beside a white road marking, stylized evergreen silhouettes in distance, sense of speed. High-quality illustrated 2000s racing game promotional graphic, clean detailed collectible toy quality. Each strip is a standalone horizontal wide landscape image, keep precise equal thirds with abrupt clean boundary. No lettering or text.

### 赛道配乐

24 首曲目取自《跑跑卡丁车》国服端游 P3553 资源包，保留双声道 Ogg Vorbis 原始数据。城镇 4 首、森林 3 首、沙漠 4 首、冰河 5 首、矿山 6 首、大城堡 2 首。矿山《钻石泪》取自 `sound_bgm_mine2.rho`，其余录音取自各主题的主包。游戏按赛道主题抽取一首，在当局循环播放。[P3553 资源包](https://github.com/kbl13350/KartSim/tree/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553) · [主题曲库的选取方式](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/client/src/timeattack/race-bgm-resources.ts)

暂停菜单中的中文曲名来自客户端的 `etc_/bgmList.xml` 和 `zeta_/cn/content/bgmList.xml`。每首歌独立封装在 `assets/audio/music/` 中，网页在选曲后读取。播放时按曲目校准增益，并在解码后平滑首尾各 2 毫秒的循环接点，保留原曲的时长与节拍。

### 大厅与完赛

大厅播放国服经典主界面曲《跑跑卡丁车》（`title_original.ogg`）。赛车刹停后，结算倒计时播放 `game_end.ogg`。成绩揭晓时播放 `game_result.ogg`。三段录音取自 P3553 的 `sound_bgm_main.rho`，以原始双声道 Ogg Vorbis 数据封装在本地。[客户端界面音乐资源](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/sound_bgm_main.rho)

结算卡的国服“结果”字样来自 `stage_gameFinalIndi.rho`。领奖台车手画面用游戏角色的骨骼、动作和表情贴图渲染为透明 WebP。普通完赛使用 f10，庆祝使用皮蛋和黑妞的 f09、宝宝的 f25、小乖的 f22。减少动态效果时使用对应静帧。网页版实现了冲线旗动画、名次揭晓和分圈计时卡。[端游结算画面资源](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/stage_gameFinalIndi.rho) · [客户端角色资源](https://github.com/kbl13350/KartSim/tree/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553)

### 道具赛

item-race.webp 是用内置 ImageGen 生成的大厅模式插画。问号箱由网页版绘制。香蕉、水苍蝇、道具槽图标、护盾纹理及部分水珠、星光和烟尘素材取自端游 p3553 的 item.rho。飞行、抛落、打滑、破泡和加速尾流动画由网页版按比赛时间驱动。[道具资源包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/item.rho)

拾取、投掷、来袭、受击、格挡、解困和加速使用 sound_fx_item.rho 中的录音片段。网页版将其裁切、调整响度并封装在 assets/audio/item-samples.js 中，可离线播放。[道具音效资源包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/sound_fx_item.rho)

插画提示词概要：经典卡丁车街机风格的超宽模式卡。左侧保留暗酒红色赛道，右侧是悬浮的红金问号箱、香蕉皮与蓝色星光，橙金色夕阳和速度线，箱外不出现文字。

## 新增端游赛道

森林木桶（forest_I01）、沙漠地狱沙丘（desert_I01）、冰河冰峰裂谷（ice_I01）、矿山宝石开采场（mine_I01）和大城堡泡沫厨房（castle_I01）的场景、天空与贴图来自端游 p3553 资源。原作美术归 NEXON 及相关权利人所有。资源封装和读取参考 KartSim 的公开实现。[p3553 资源镜像](https://github.com/kbl13350/KartSim/tree/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553) · [赛道名称和难度目录](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/server-go/internal/data/economy/track-directory.json)

assets/tracks 下的五个脚本分别封装一张赛道的静态 GLB。网页版按所选赛道加载场景，用端游路段和路面网格生成驾驶路线、碰撞边界和小地图。森林、沙漠、冰河和矿山的局部路线参照端游电脑驾驶轨迹校准，城堡坡道按场景高度校准。矿山采用主赛线。四张带道具箱数据的地图沿用主线可拾取的端游箱位，冰河冰峰裂谷为网页版道具赛另设箱位。城堡场景的两块小装饰面采用临近部件的同主题贴图。

assets/previews 中的五张大厅预览均由网页版的实际赛道和赛车场景渲染。

## 新增端游赛车

马拉松 G3（marathon3）、合金 R4（solid4）、尖锋 PRO（saber5）、爆烈SR（burst6）和熊猫车 G3（panda1）的车身、车轮及贴图取自端游 p3553 的 DataPack2。网页版保留了每辆车的驾驶员座位、转向和排气挂点，并按端游 itemTable 的出厂颜色与高光合成车漆。车牌沿用了棉花糖 C1 导出中的图样。assets/karts 中每个脚本内嵌一辆车的模型和贴图，可离线加载。原作美术归 NEXON 及相关权利人所有。[p3553 资源镜像](https://github.com/kbl13350/KartSim/tree/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553) · [端游车型目录](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/server-go/internal/data/economy/vehicle-directory.json)

爆烈SR 的普通和氮气姿态取自同车的 f00 和 f02 动作文件。车体展开、收回分别使用 f01 和 f03 的原始关键帧。双排气位和六个变形喷口使用国服 param@cn.xml 的挂点名称。[爆烈SR 原始资源包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/DataPack2_00006.rho5)

车辆调校参照国服参数。网页版使用自己的驾驶物理和道具赛规则换算车辆差异。熊猫车 G3 的道具特性参照国服车型说明。[国服参数数据](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/server-go/internal/data/economy/vehicle-details.json) · [国服道具车介绍](https://popkart.tiancity.com/homepage/guide/car_else.html)

## 赛车模型细化

网页版以六辆端游赛车为底模，为车壳折边、座椅和熊猫曲面补充网格，沿用原版车漆图案、角色座位和变形挂点。五辆竞速车的方向盘在原握把位置重建了握圈、辐条和中心按钮，排气嘴按各车原有的圆形或方形轮廓增加唇边与内壁。爆烈 SR 的排气件随原版变形机构运动。

kart-wheels.js 按原轮毂中心、车轴和轮胎尺寸生成圆润胎肩、胎纹与轮辋。熊猫车沿用三轮底盘和黑爪外形。kart-finish.js 为车身曲面添加柔和明暗与高光。车库预览由比赛使用的同一套细化模型和材质离线渲染。

## 新增端游车手

大厅里的四张角色头像使用实际角色模型和端游待机动作渲染，保存在 assets/drivers/previews 中。

黑妞（dizni）、宝宝（bazzi）和小乖（uni）的模型、骨架、脸部贴图和服装贴图取自端游 p3553。网页版依据 itemTable.kml 的人物原色与高光合成服装，并按原版双层脸部贴图还原宝宝的表情。每位车手的 24 个关节、蒙皮和驾驶动作均随各自模型封装在 assets/drivers 内，可离线加载。[黑妞角色包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/character_dizni.rho) · [宝宝角色包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/character_bazzi.rho) · [小乖角色包](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/character_uni.rho)

直行、左右转向分别使用 f40、f41、f42。宝宝使用自己角色包内的动作，黑妞和小乖使用端游的公共动作。网格与骨架的转换参考 kartemu 的人物导出器。[公共驾驶动作](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/mirror/p3553/character_common.rho) · [kartemu 人物导出器](https://github.com/denjhang/kartemu/blob/7342bda855d1959e3112753d439b3dcbcbd0ffc9/tools/char_gltf.py)

## 赛道索引与反向挑战

根目录的 track-catalog.csv 根据 [KartSim 赛道目录](https://github.com/kbl13350/KartSim/blob/6c631c8ca1c8ad5986823602b1b5da181052a9e4/server-go/internal/data/economy/track-directory.json) 整理。保留目录中的难度值（0 至 6）、地区版、旧版和反向记录。每行对应一个目录 ID，多个 ID 可能使用同一条路线。“仅目录”表示只有资料，游戏中无法选择。

五条本地反向挑战使用项目已有正向场景、路牌和预览，反转行驶路线与左右边界，独立计时。冰河反向在开阔冰面采用较窄的行驶范围。反向挑战没有使用端游反向版的独立场景数据。
