<template>
    <template v-if="group.value === 'adventure'">
        <AdventureResult
            v-for="item in items"
            :key="item[group.idField]"
            :item="item"
            :keyword="keyword"
            :client="client"
        />
    </template>
    <template v-else-if="group.database">
        <DatabaseResult
            v-for="item in items"
            :key="[item[group.idField], item.Level, item.is_mobile].join(':')"
            :entity="group"
            :item="item"
            :keyword="keyword"
            :client="client"
        />
    </template>
    <template v-else-if="!group.wiki">
        <PvxResult
            v-for="item in items"
            :key="item[group.idField]"
            :item="item"
            :kind="group.value"
            :label="group.label"
            :keyword="keyword"
            :client="client"
        />
    </template>
    <WikiResult
        v-else
        v-for="item in items"
        :key="item.id || item.ID"
        :item="item"
        :kind="group.value"
        :keyword="keyword"
        :client="client"
    />
</template>

<script>
import WikiResult from "./WikiResult.vue";
import DatabaseResult from "./DatabaseResult.vue";
import PvxResult from "./PvxResult.vue";
import AdventureResult from "./AdventureResult.vue";

export default {
    name: "GameRows",
    components: { DatabaseResult, WikiResult, AdventureResult, PvxResult },
    props: {
        group: Object,
        items: Array,
        keyword: String,
        client: String,
    },
};
</script>
