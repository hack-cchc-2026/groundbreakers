import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Mail, LockKeyhole, Eye, EyeOff } from 'lucide-react'
import '@fontsource-variable/mona-sans'
import Scene from './Scene'
import './styles.css'
import Projects from './Projects.jsx'
import AuditCase from './AuditCase.jsx'
import Demo from './Demo'

function GoogleMark() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.74 3.27-8.09Z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
    <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9Z"/>
    <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.14-3.15A10.6 10.6 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/>
  </svg>
}

function MicrosoftMark() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 21 21">
    <path fill="#f35325" d="M0 0h10v10H0z"/><path fill="#81bc06" d="M11 0h10v10H11z"/>
    <path fill="#05a6f0" d="M0 11h10v10H0z"/><path fill="#ffba08" d="M11 11h10v10H11z"/>
  </svg>
}

function Login() {
  const [visible, setVisible] = useState(false)
  return <section className="login" aria-labelledby="title">
    <form className="fields" noValidate onSubmit={enterDemo}>
      <h1 id="title">Inicia sesión</h1>
      <p className="lead">Accede a tu espacio de trabajo.</p>
      {/* Boceto local: sin envío, persistencia ni conexión a proveedores. */}
      <div className="entry">
        <label htmlFor="email">Correo electrónico</label>
        <div className="control">
          <Mail />
          <input type="email" id="email" placeholder="nombre@empresa.cl" autoComplete="off" />
        </div>
      </div>
      <div className="entry">
        <label htmlFor="password">Contraseña</label>
        <div className="control">
          <LockKeyhole />
          <input type={visible ? 'text' : 'password'} id="password" placeholder="••••••••" autoComplete="off" />
          <button type="button" className="reveal" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setVisible(v => !v)}>{visible ? <EyeOff/> : <Eye/>}</button>
        </div>
      </div>
      <div className="options">
        <label className="remember"><input type="checkbox" />Recordarme</label>
        <button type="button" className="link">¿Olvidaste tu contraseña?</button>
      </div>
      <button type="submit" className="submit">Iniciar sesión</button>
      <div className="divider">o continúa con</div>
      <div className="providers">
        <button type="button" onClick={enterDemo}><GoogleMark/>Google</button>
        <button type="button" onClick={enterDemo}><MicrosoftMark/>Microsoft</button>
      </div>
      <p className="account">¿No tienes una cuenta? <button type="button" className="link">Regístrate</button></p>
    </form>
  </section>
}

function enterDemo(event) {
  event.preventDefault()
  window.location.hash = '/proyectos'
}

function App() {
  const [route, setRoute] = useState(window.location.hash)
  useEffect(() => {
    const navigate = () => {
      setRoute(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  const inWorkspace = route.startsWith('#/proyectos')
  const inAudit = route.startsWith('#/auditorias/')
  useEffect(() => {
    document.title = (inAudit ? 'Caso de auditoría' : inWorkspace ? 'Proyectos' : 'Iniciar sesión') + ' · GroundZero'
  }, [inWorkspace,inAudit])
  if (inAudit) return <AuditCase key={route} route={route}/>
  if (inWorkspace) return <Projects/>
  return <main className="signin">
    <section className="showcase" aria-label="GroundZero">
      <div className="brand"><img src="/mark.svg" alt=""/>GroundZero</div>
      <Scene/>
    </section>
    <Login/>
  </main>
}

// /demo conserva el recorrido guiado de Providencia conectado a la API y al agente.
const isDemo = window.location.pathname.replace(/\/$/, '') === '/demo'
if (isDemo) document.title = 'Demo Providencia · GroundZero'
createRoot(document.querySelector('#root')).render(isDemo ? <Demo/> : <App/>)
