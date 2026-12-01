# BFF成都旅行 | Travel Planner & Expense Tracker

专为 **Pei Kiak · Chun Lei · Suki** 打造的 2027年9月22日–9月26日成都/九寨沟5天旅行规划与费用分摊网站。

## 1. 本地预览方法（无需安装任何编程软件）
直接双击打开文件夹里的 `index.html` 即可在浏览器中完整使用，所有数据会自动保存在浏览器中，刷新不会丢失。

## 2. 免费发布上线（GitHub Pages，手机和电脑都能打开）
1. 打开你的 GitHub：https://github.com/chiapeikiak4658-cow
2. 点击右上角 **+** -> **New repository**，仓库名称填 `bff-chengdu-trip`，选择 **Public**，点击 **Create repository**。
3. 点击 **uploading an existing file**，把整个 `bff-chengdu-trip` 文件夹里的所有文件（`index.html`、`css/`、`js/`、`assets/`）拖进去，点击 **Commit changes**。
4. 进入仓库的 **Settings** -> 左侧 **Pages** -> **Branch** 选择 `main` 和 `/ (root)` -> 点击 **Save**。
5. 等待 1~2 分钟，网站就会自动生成免费 HTTPS 网址：`https://chiapeikiak4658-cow.github.io/bff-chengdu-trip/`，三人用手机或电脑直接打开即可！

## 3. 开启三人实时云端同步（Supabase 100% 免费方案）
网址公开访问但**私人旅行数据完全受账号登录和数据库权限保护**：
1. 打开 https://supabase.com 注册免费账号并创建项目（Free Plan 免费）。
2. 在左侧菜单点击 **SQL Editor** -> **New query**，复制本项目中的 `supabase-setup.sql` 内容，把其中的三个示例邮箱改成你们三人的真实邮箱，点击 **Run**。
3. 在左侧菜单 **Authentication** -> **Users**，点击 **Add user** 为你们三人各自创建登录邮箱和密码。
4. 在左侧菜单 **Project Settings** -> **API**，复制 **Project URL** 和 **anon public key**。
5. 打开你们的旅行网站，点击右上角 **设置**，粘贴 URL 和 Key 保存，然后登录自己的账号即可实时同步！

## 4. 费用说明（绝无隐形收费）
- **GitHub Pages**：完全免费。
- **Supabase Free Plan**：完全免费（足够三人长期使用）。
- **高德地图 / Google Maps 跳转导航**：完全免费，无需 API Key。
- **Google Places 自动联想 & 页内地图（可选）**：Google Cloud 需绑定信用卡（每月有免费额度）。如不想绑定，**留空不填即可完全免费使用全部功能**。
