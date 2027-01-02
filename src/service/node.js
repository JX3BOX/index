import store from "@/store";
import { $node } from "@jx3box/jx3box-common/js/api";

function getDatabaseStat({ client = store.state.client } = {}) {
    return $node().get(`/`, {
        params: {
            client
        }
    });
}

function getCelebrities({ client = store.state.client } = {}) {
  return $node().get(`/celebrities`, {
      params: {
          client
      }
  });
}

export { getDatabaseStat, getCelebrities };
