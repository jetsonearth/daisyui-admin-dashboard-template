import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  isOpen: true,
}

export const sidebarSlice = createSlice({
  name: 'sidebar',
  initialState,
  reducers: {
    openSidebar: (state) => {
      state.isOpen = true
    },
    closeSidebar: (state) => {
      state.isOpen = false
    },
    toggleSidebar: (state) => {
      state.isOpen = !state.isOpen
    },
  },
})

export const { openSidebar, closeSidebar, toggleSidebar } = sidebarSlice.actions
export const selectSidebarOpen = (state) => state.sidebar.isOpen

export default sidebarSlice.reducer
