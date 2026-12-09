# h5-prototypes

五套纯本地的交互练习 H5，纯静态，可部署在 GitHub Pages 或腾讯云 EdgeOne Makers。

- 访问地址：https://zhenghowy.github.io/h5-prototypes/
- GitHub 仓库：https://github.com/zhenghowy/h5-prototypes
- Gitee 镜像：https://gitee.com/zhenghaoyang/h5-prototypes

> Gitee Pages 已下线，Gitee 仓库仅作为代码镜像；在线预览请使用 GitHub Pages。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 五套练习的入口页 |
| `choice/` | 把选择还给自己：关于冲动、选择与恢复的 8 节练习 |
| `self-discipline/` | 开始一点点：把自律拆成可执行的小动作 |
| `growth/` | 生长练习：个人成长 8 节课程 + 此刻、成长轮、记录、4 周计划 |
| `quit-smoking/` | 我从来不吸烟：身份句、场景钩子、3 分钟延迟与失手复位 |
| `beyond-threshold/` | 门槛练习：基于《超越生死门》的专注、倒序复盘与内在戒律，8 节课程 + 定心工具 |

## 特点

- 纯静态：无构建步骤，可直接由 GitHub Pages 或 EdgeOne Makers 托管。
- 无后端：不使用登录、服务器、数据库、排行榜。
- 数据本地：使用浏览器 `localStorage`，各套练习的存储键互不冲突。
- 可迁移：每套练习的「计划」页支持导出 / 导入 JSON 备份。

## 本地运行

```bash
cd h5-prototypes
python3 -m http.server 4521
```

打开 `http://127.0.0.1:4521/`。

## 部署到 EdgeOne Makers

仓库根目录已包含 `edgeone.json`，声明输出目录为仓库根目录；本项目无构建步骤，可直接导入：

1. 在 [EdgeOne Makers 控制台](https://console.tencentcloud.com/edgeone/makers) 新建项目，选择「导入 Git 仓库」，授权并选择 `zhenghowy/h5-prototypes`。
2. 框架预设选「Other / 静态站点」。
3. 构建命令留空，输出目录填 `.`。
4. 点击部署，完成后使用平台分配的默认域名访问。

后续向 `main` 推送会自动触发重新部署。默认域名通常无需备案；如需绑定自定义域名并使用中国大陆节点，域名需完成 ICP 备案。

## 内容边界

这些页面是自助练习，不是心理治疗、诊断或医疗建议，也不承诺确定结果。如果持续情绪低落、失眠、失去兴趣，或出现伤害自己的念头，请尽快联系可信任的人或当地专业心理/医疗资源。

「我从来不吸烟」来自一篇个人经验叙述，不是临床戒烟指南。尼古丁依赖和戒断反应对一部分人是真实存在的；如需药物或行为干预，可咨询当地戒烟门诊或拨打 12320 卫生健康热线。出现胸痛、晕厥或严重呼吸困难时，请立即就医。

「门槛练习」是《超越生死门》（鲁道夫·史丹勒）的阅读陪伴，不摘录原文，也不复述书中的灵视、业力等形而上主张。它是一套专注与自我观察的练习，不是宗教服务、心理治疗或医疗建议，不承诺任何超自然能力。如果你有精神疾病史、正在服药或近期经历重大丧失，开始这类内观练习前请先咨询专业人士。
