import { baseSetupStore } from 'isp-admin-ui-kit'

import { itemsApi } from '../services/itemsApi'

export const store = baseSetupStore({ itemsApi })
