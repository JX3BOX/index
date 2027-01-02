<template>
    <div class="p-author" :aria-busy="loading">
        <div class="m-author-intro">
            <p>{{ $t("about.author.intro") }}</p>
            <a class="u-author-join" :href="$store.getters.siteRoot + 'dashboard/cooperation'" target="_blank" rel="noopener noreferrer">
                <i class="el-icon-right"></i>
                <span>{{ $t("about.author.join") }}</span>
            </a>
        </div>

        <div v-if="loading" class="m-author-skeleton" aria-hidden="true">
            <div class="m-author-skeleton__grid">
                <div v-for="item in 20" :key="item" class="m-author-skeleton__card">
                    <span class="u-author-skeleton u-author-skeleton--avatar"></span>
                    <span class="u-author-skeleton u-author-skeleton--name"></span>
                </div>
            </div>
        </div>
        <div class="m-author-panel" v-else-if="list.length">
            <div class="m-author-list">
                <a
                    v-for="item in list"
                    :key="item.ID"
                    class="m-author-card"
                    :href="`${$store.getters.siteRoot}author/${item.ID}`"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <img class="u-avatar" :src="showAvatar(item.user_avatar)" :alt="item.display_name" />
                    <span class="u-name">{{ item.display_name }}</span>
                </a>
            </div>
        </div>
    </div>
</template>

<script>
import { getSuperAuthor } from "@/service/about";
import { showAvatar } from "@jx3box/jx3box-common/js/utils";

export default {
    name: "SuperAuthor",
    data() {
        return {
            list: [],
            loading: true,
        };
    },
    methods: {
        load() {
            getSuperAuthor().then((data) => {
                this.list = data || [];
            }).finally(() => {
                this.loading = false;
            });
        },
        showAvatar(url) {
            return showAvatar(url, "m");
        },
    },
    mounted() {
        this.load();
    },
};
</script>

<style lang="less">
.p-author {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 1176px;
    margin: 0 auto;
}

.m-author-intro {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    margin-bottom: 32px;

    p {
        margin: 0;
        color: #726857;
        font-family: "OPPOSans", "Microsoft YaHei", sans-serif;
        font-size: 20px;
        font-weight: 500;
        line-height: 1.6;
    }
}

.u-author-join {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    gap: 10px;
    min-width: 176px;
    box-sizing: border-box;
    padding: 8px 24px;
    border-radius: 99px;
    background: linear-gradient(90deg, #b09461 0%, #c6ac7f 52%, #b09461 100%);
    color: #fff;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    text-decoration: none;
    box-shadow: 0 12px 24px rgba(176, 148, 97, 0.22);
    transition: transform 0.15s ease, box-shadow 0.15s ease;

    i {
        margin: 0;
        font-size: 18px;
        font-weight: 700;
        transform: rotate(135deg);
    }

    &:hover,
    &:focus-visible {
        color: #fff;
        transform: translateY(-1px);
        box-shadow: 0 16px 30px rgba(176, 148, 97, 0.3);
    }
}

.m-author-panel {
    box-sizing: border-box;
    width: 100%;
    padding: 24px;
    border-radius: 24px;
    background: rgba(255, 255, 255, 0.5);
}

.m-author-list {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
    box-sizing: border-box;
    width: calc(100% + 8px);
    max-height: calc(100vh - 320px);
    margin-right: -8px;
    padding: 8px 0;
    overflow-x: hidden;
    overflow-y: auto;
    .scrollbar();
}

.m-author-card {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 8px;
    box-sizing: border-box;
    min-height: 48px;
    padding: 12px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.9);
    color: #666;
    font-family: "OPPOSans", "Microsoft YaHei", sans-serif;
    font-size: 16px;
    font-weight: 500;
    line-height: 1.35;
    text-decoration: none;
    &:focus-visible {
        outline: 2px solid rgba(176, 148, 97, 0.45);
        outline-offset: 2px;
    }
}

.p-author .u-avatar {
    flex: 0 0 24px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    object-fit: cover;
    background: #fff;
}

.p-author .u-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.m-author-skeleton {
    box-sizing: border-box;
    width: 100%;
    padding: 24px;
    border-radius: 24px;
    background: rgba(255, 255, 255, 0.5);
}

.m-author-skeleton__grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
}

.m-author-skeleton__card {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    min-width: 0;
    min-height: 48px;
    padding: 12px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.9);
}

.u-author-skeleton {
    display: block;
    background: linear-gradient(90deg, rgba(121, 130, 148, 0.1) 25%, rgba(121, 130, 148, 0.2) 37%, rgba(121, 130, 148, 0.1) 63%);
    background-size: 400% 100%;
    animation: author-skeleton-loading 1.4s ease infinite;
}

.u-author-skeleton--avatar {
    flex: 0 0 24px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
}

.u-author-skeleton--name {
    width: 62%;
    height: 14px;
    border-radius: 999px;
}

@keyframes author-skeleton-loading {
    0% {
        background-position: 100% 50%;
    }

    100% {
        background-position: 0 50%;
    }
}

@media screen and (min-width: 721px) and (max-width: 1280px) {
    .m-author-intro {
        gap: 16px;
        margin-bottom: 18px;

        p {
            font-size: 14px;
        }
    }

    .u-author-join {
        min-width: 136px;
        padding: 6px 18px;
        font-size: 16px;

        i {
            font-size: 15px;
        }
    }

    .m-author-panel {
        padding: 16px;
        border-radius: 18px;
    }

    .m-author-skeleton {
        padding: 16px;
        border-radius: 18px;
    }

    .m-author-skeleton__grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .m-author-skeleton__card {
        min-height: 40px;
        padding: 8px 10px;
    }

    .m-author-list {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        width: calc(100% + 8px);
        max-height: calc(100vh - 190px);
        margin-right: -8px;
        padding: 6px 0;
    }

    .m-author-card {
        min-height: 40px;
        padding: 8px 10px;
        font-size: 13px;
    }
}

@media screen and (max-width: @phone) {
    .p-author {
        padding: 0;
    }

    .m-author-intro {
        align-items: stretch;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 14px;

        p {
            padding: 0 2px;
            color: #655d50;
            font-size: 14px;
            line-height: 1.7;
        }
    }

    .u-author-join {
        width: 100%;
        min-width: 0;
        min-height: 42px;
        padding: 9px 20px;
        font-size: 15px;
        box-shadow: 0 8px 18px rgba(176, 148, 97, 0.18);
    }

    .m-author-panel {
        padding: 8px;
        border-radius: 16px;
        background: rgba(255, 255, 255, 0.62);
    }

    .m-author-skeleton {
        padding: 8px;
        border-radius: 16px;
    }

    .m-author-skeleton__grid {
        grid-template-columns: 1fr;
    }

    .m-author-list {
        grid-template-columns: 1fr;
        gap: 6px;
        width: 100%;
        max-height: none;
        margin-right: 0;
        padding: 0;
    }

    .m-author-card,
    .m-author-skeleton__card {
        min-height: 48px;
        padding: 10px 12px;
        border-radius: 10px;
    }

    .m-author-card {
        font-size: 15px;
    }

    .p-author .u-avatar,
    .u-author-skeleton--avatar {
        flex-basis: 28px;
        width: 28px;
        height: 28px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .u-author-skeleton {
        animation: none;
    }
}
</style>
