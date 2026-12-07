# h5-prototypes

三套纯本地的交互练习 H5，纯静态部署在 GitHub Pages。

- 访问地址：https://zhenghowy.github.io/h5-prototypes/
- GitHub 仓库：https://github.com/zhenghowy/h5-prototypes
- Gitee 镜像：https://gitee.com/zhenghaoyang/h5-prototypes

> Gitee Pages 已下线，Gitee 仓库仅作为代码镜像；在线预览请使用 GitHub Pages。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 三套练习的入口页 |
| `choice/` | 把选择还给自己：关于冲动、选择与恢复的 8 节练习 |
| `self-discipline/` | 开始一点点：把自律拆成可执行的小动作 |
| `growth/` | 生长练习：个人成长 8 节课程 + 此刻、成长轮、记录、4 周计划 |

## 特点

- 纯静态：无构建步骤，直接由 GitHub Pages 托管。
- 无后端：不使用登录、服务器、数据库、排行榜。
- 数据本地：使用浏览器 `localStorage`，各套练习的存储键互不冲突。
- 可迁移：每套练习的「计划」页支持导出 / 导入 JSON 备份。

## 本地运行

```bash
cd h5-prototypes
python3 -m http.server 4521
```

打开 `http://127.0.0.1:4521/`。

## 内容边界

这些页面是自助练习，不是心理治疗、诊断或医疗建议，也不承诺确定结果。如果持续情绪低落、失眠、失去兴趣，或出现伤害自己的念头，请尽快联系可信任的人或当地专业心理/医疗资源。
