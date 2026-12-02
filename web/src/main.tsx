import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/base.css'
import { App } from './App.tsx'
import { followTheComputer } from './light.ts'
import './fonts.css'
import './tokens.css'
import '../../design/system/project/components/bundle.css'
import './style.css'

followTheComputer()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
