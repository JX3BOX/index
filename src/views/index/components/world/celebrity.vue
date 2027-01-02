<template>
    <div class="m-world-block m-celebrity-wrap">
        <el-divider v-if="showHeader" content-position="left">
            {{ $t("index.world.report.celebrity") }}
            <template v-if="type === '2'"> &nbsp;·&nbsp;{{ $t("index.world.celebrity.titleSuffix.hxxm") }} </template>
            <template v-if="type === '3'"> &nbsp;·&nbsp;{{ $t("index.world.celebrity.titleSuffix.ylc") }} </template>
            &nbsp;·&nbsp;
            <el-select v-if="showSwitch" v-model="type" @change="typeChange">
                <el-option v-for="type in types" :key="type.value" :label="type.label" :value="type.value"></el-option>
            </el-select>
        </el-divider>
        <div class="m-celebrity-content">
            <div class="u-table-header">
                <div class="u-row">
                    <div class="u-item">{{ $t("index.world.celebrity.time") }}</div>
                    <div class="u-item">{{ $t("index.world.celebrity.place") }}</div>
                    <div class="u-item">{{ $t("index.world.celebrity.stage") }}</div>
                </div>
            </div>
            <div v-if="list.length" class="u-table-body">
                <el-tooltip v-for="(item, i) in list" :key="i" placement="left" popper-class="celebrity-notice-tooltip">
                    <template #content>
                        <div>{{ item.desc }}</div>
                    </template>
                    <div class="u-row" :class="!i && 'current-item'">
                        <div class="u-item">
                            <i v-if="!i" class="u-icon"></i>
                            <span>{{ item.timeFormat }}</span>
                        </div>
                        <div class="u-item" v-if="type === '1'">
                            <template v-if="item.oldKey === 'y8'"> {{ $t("index.world.celebrity.specialEvent") }} </template>
                            {{ item.site }}
                        </div>
                        <div class="u-item" v-else-if="item.key === 'p3'">{{ item.site }}</div>
                        <div class="u-item" v-else>{{ item.map + "·" + item.site }}</div>
                        <div class="u-item">
                            <span><img :src="`${iconPath}/minimap_${item.icon}.png`" />{{ item.stage }}</span>
                        </div>
                    </div>
                </el-tooltip>
            </div>
        </div>
    </div>
</template>
<script>
import { captureException } from "@/utils/observability";
// import { getCelebrities } from "@/service/node";
import { getCelebrities } from "@/service/cms";
import dayjs from "@/utils/day";
import { sortBy } from "@/utils/index";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";
export default {
    name: "celebrity",
    props: {
        showHeader: {
            type: Boolean,
            default: true,
        },
        showSwitch: {
            type: Boolean,
            default: true,
        },
        typeValue: {
            type: String,
            default: "",
        },
    },
    data: function () {
        return {
            loading: false,
            list: [],
            showNum: 3,
            celebrityList: [],
            currentDate: {
                h: dayjs.tz().hour(),
                m: dayjs.tz().minute(),
            },
            type: "3",
            iconPath: JX3BOX.__imgPath + "pve/minimap",
        };
    },
    computed: {
        client() {
            return this.$store.state.client;
        },
        types() {
            return [
                { label: this.$t("index.world.celebrity.types.qiongyew"), value: "3" },
                { label: this.$t("index.world.celebrity.types.pifeng"), value: "2" },
                { label: this.$t("index.world.celebrity.types.yuncong"), value: "1" },
                { label: this.$t("index.world.celebrity.types.chutian"), value: "0" },
            ];
        },
    },
    methods: {
        typeChange(type) {
            this.type = type;
            this.loadData();
            this.$emit("type-change", type);
        },
        loadData() {
            this.loading = true;
            return getCelebrities({ type: this.type })
                .then((res) => {
                    const data = res.data?.data || [];
                    this.celebrityList = data.map((item) => {
                        item.icon = Number(item.icon);
                        item.time = Number(item.time);
                        return item;
                    });
                })
                .finally(() => {
                    this.getList(this.currentDate);
                    this.loading = false;
                })
                .catch((error) => {
                    captureException(error, { action: "load_list" });
                    this.loading = false;
                });
        },
        toFormatTime(h, m) {
            if (h >= 24) {
                const day = Math.floor(h / 24);
                h = h - 24 * day;
            }
            const formatM = m.toString().padStart(2, "00");
            return `${h}:${formatM}`.padStart(5, "00:00");
        },
        // 处理楚天社
        getChu(date) {
            const currentKey = "c" + (date.h % 2 === 0 ? "0" : "1") + (date.m < 30 ? "0" : "1");
            const isEqualMinute = this.celebrityList.findIndex((item) => {
                return item.key === currentKey && item.time === date.m;
            });
            let index = 0;
            if (isEqualMinute !== -1) {
                // 包含当前时间
                index = isEqualMinute;
            } else {
                // 不包含
                const nIndex = this.celebrityList.findIndex((item) => {
                    return item.key === currentKey && item.time > date.m;
                });
                if (nIndex === -1) {
                    // 当前key中最后一个
                    index = this.celebrityList.findLastIndex((item) => {
                        return item.key === currentKey;
                    });
                } else {
                    index = nIndex - 1;
                }
            }
            // 13: 57
            let list = this.celebrityList.slice(index, index + this.showNum);
            let newList = [];
            if (list.length < this.showNum) {
                newList = list.concat(this.celebrityList.slice(0, this.showNum - list.length));
            } else {
                newList = [].concat(list);
            }
            this.list = newList.map((item) => {
                // 当前时间
                let h = this.currentDate.h;
                // "双数整点 c00 双数半点 c01 单数整点 c10 单数半点 c11" "烂柯山 晟江 百溪 楚州"
                // 烂柯山 晟江/烂柯山 晟江 不变
                // 晟江 百溪/晟江 百溪 加1
                // 百溪 楚州/百溪 楚州 不变
                // 楚州 烂柯山/楚州 烂柯山 加1
                if (currentKey === "c01" && item.key === "c10") {
                    h = h + 1;
                }
                if (currentKey === "c11" && item.key === "c00") {
                    h = h + 1;
                }
                item.h = h;
                item.timeFormat = this.toFormatTime(h, item.time);
                return item;
            });
        },
        // 处理云从社
        getYun(date) {
            // 循环事件
            const circleList = this.celebrityList.filter((item) => item.key !== "y8");
            const currentKey = "y" + (date.h % 2 === 0 ? "0" : "1");
            const isEqualMinute = circleList.findIndex((item) => {
                return item.key === currentKey && item.time === date.m;
            });
            let index = 0;
            if (isEqualMinute !== -1) {
                // 包含当前时间
                index = isEqualMinute;
            } else {
                // 不包含
                const nIndex = circleList.findIndex((item) => {
                    return item.key === currentKey && item.time > date.m;
                });
                if (nIndex === -1) {
                    // 当前key中最后一个
                    index = circleList.findLastIndex((item) => {
                        return item.key === currentKey;
                    });
                } else {
                    index = nIndex - 1;
                }
            }

            let list = circleList.slice(index, index + this.showNum);
            let newList = [];
            if (list.length < this.showNum) {
                newList = list.concat(circleList.slice(0, this.showNum - list.length));
            } else {
                newList = [].concat(list);
            }
            const circleNumList = newList.map((item) => {
                // 当前时间
                let h = this.currentDate.h;
                if (currentKey !== item.key) {
                    h = h + 1;
                }
                item.h = h;
                item.m = item.time;
                item.timeFormat = this.toFormatTime(h, item.time);
                return item;
            });

            // 8小时cd事件
            const y8List = this.celebrityList.filter((item) => item.key === "y8");
            const y8FormatList = [];
            for (let i = 0; i < 24; i += 8) {
                y8List.forEach((item) => {
                    const h = item.hour + i < 24 ? item.hour + i : item.hour + i - 24;
                    const timeFormat = `${h.toString().padStart(2, "00")}:${item.time}`;
                    y8FormatList.push({
                        ...item,
                        id: item.id + "" + item.hour + i,
                        timeFormat: timeFormat,
                        hour: h,
                        h: h,
                        m: item.time,
                        oldKey: item.key,
                        key: "y" + (h % 2 === 0 ? "0" : "1"),
                    });
                });
            }
            const y8FilterList = y8FormatList.filter((item) => {
                const num = item.h * 60 + item.m;
                const firstNum = circleNumList[0].h * 60 + circleNumList[0].m;
                const lastNum =
                    circleNumList[circleNumList.length - 1].h * 60 + circleNumList[circleNumList.length - 1].m;
                return num >= firstNum && num <= lastNum;
            });
            let combineList = [];
            if (y8FilterList.length) {
                combineList = circleNumList.concat(y8FilterList).sort(sortBy("h", "time"));
                if (combineList[0].h * 60 + combineList[0].m < date.h * 60 + date.m) {
                    combineList.splice(0, 1);
                }
            } else {
                combineList = circleNumList;
            }

            this.list = combineList.slice(0, this.showNum);
        },
        // 处理披风会/穹野卫
        getPi(date) {
            // 3小时循环事件
            // 当前时间
            const currentH = date.h % 3;
            const preH = currentH === 0 ? 2 : currentH - 1;
            const nextH = currentH === 2 ? 0 : currentH + 1;

            const circleList = this.celebrityList.filter((item) => item.key === "p3" && Number(item.hour) === currentH);
            const preList = this.celebrityList.filter((item) => item.key === "p3" && Number(item.hour) === preH);
            const nextList = this.celebrityList.filter((item) => item.key === "p3" && Number(item.hour) === nextH);

            let index = -1;
            index = circleList.findIndex((item) => {
                return item.time === date.m;
            });
            if (index === -1) {
                index = circleList.findIndex((item) => {
                    return item.time > date.m;
                });
                if (index > 0) {
                    index = index - 1;
                } else if (index === -1 && date.m > circleList[circleList.length - 1].time) {
                    index = circleList.length - 1;
                }
            }
            // 当前小时的第一项， 且当前时间大于当前项的时间时取上一小时的最后一项
            let list =
                index === 0 && circleList[0].time > date.m
                    ? [preList[preList.length - 1]].concat(circleList.slice(0, this.showNum - 1))
                    : circleList.slice(index, index + this.showNum);
            let newList = [];
            if (list.length < this.showNum) {
                newList = list.concat(nextList.slice(0, this.showNum - list.length));
            } else {
                newList = [].concat(list);
            }
            const circleNumList = newList.map((item) => {
                // 当前时间
                let h = this.currentDate.h;
                if (Number(item.hour) === preH) {
                    h = h - 1;
                }
                if (Number(item.hour) === nextH) {
                    h = h + 1;
                }
                item.m = item.time;
                item.timeFormat = this.toFormatTime(h, item.time);
                return item;
            });
            this.list = circleNumList;
        },
        getList(date) {
            if (this.type === "0") {
                this.getChu(date);
            } else if (this.type === "1") {
                this.getYun(date);
            } else {
                this.getPi(date);
            }
        },
    },
    watch: {
        typeValue: {
            immediate: true,
            handler(type) {
                if (!type) return;
                if (type !== this.type) {
                    this.type = type;
                }
                this.loadData();
            },
        },
        currentDate: {
            immediate: true,
            deep: true,
            handler(date) {
                if (this.list.length) {
                    this.getList(date);
                }
            },
        },
    },
    created() {
        if (!this.typeValue) {
            this.loadData();
        }
    },
    mounted() {
        setInterval(() => {
            if (this.currentDate.h !== dayjs.tz().hour() || this.currentDate.m !== dayjs.tz().minute()) {
                this.currentDate = {
                    h: dayjs.tz().hour(),
                    m: dayjs.tz().minute(),
                };
            }
        }, 1000);
    },
};
</script>
<style lang="less">
@import "@/assets/css/index/world/celebrity.less";
</style>
