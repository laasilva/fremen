import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/base.css'
import { App } from './App.tsx'
import { follow } from './light.ts'
import { readOptions } from './options.ts'
import { Gate } from './SignedOut.tsx'
import { begin } from './signin.ts'
import './fonts.css'
import './tokens.css'
import '../../design/system/project/components/bundle.css'
import './style.css'

// Before the first picture, so that it doesn't start in the other light.
follow(readOptions(localStorage).light)()

// The one-time code leaves the address before anything is fetched; then the page is drawn.
void begin().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Gate>
        <App />
      </Gate>
    </StrictMode>,
  ),
)
