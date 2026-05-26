import { createStartHandler, defaultRenderHandler } from '@tanstack/react-start/server'
import { getRouter } from './router'
import { App } from './App'

export default createStartHandler({
  createRouter: getRouter,
  renderHandler: defaultRenderHandler,
})(App)
