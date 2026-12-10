import { ChevronDown, LayoutDashboard, LogOut, UserCircle2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { getInitials } from '../utils/format';

const statusMessages = {
  GOOD: [
    'La web anda tan bien que hasta los formularios parecen estar de vacaciones.',
    'La plataforma responde como si tuviera café y sueño cero.',
    'Todo va tan smooth que el navegador casi se pone a cantar.',
    'Los datos se mueven con más gracia que un voluntario en la mañana.',
    'La app está funcionando mejor que un reloj de la FESORCAM.',
    'Cada clic parece un éxito con sonrisa incluida.',
    'La web está tan estable que podríamos darle un premio de asistencia.',
    'Hasta el login entra con estilo y sin drama.',
    'La interfaz responde con tanta rapidez que casi da envidia.',
    'Los botones hacen caso a la primera; eso ya es un logro.',
    'La app está viva, despierta y con buena energía.',
    'Parece que la base está funcionando mejor que la cafetera del despacho.',
    'Todo se carga tan limpio que da gusto abrir la pestaña.',
    'La plataforma está tan bien que hasta los errores se han ido de vacaciones.',
    'La navegación va tan bien que casi parece magia de oficina.',
    'La web está funcionando con la misma solvencia que un buen voluntario.',
    'No hay ruido, no hay caos, solo rendimiento con buena actitud.',
    'La app está tan estable que casi parece mentira en una demo.',
    'Todo responde con tanta fluidez que da gusto trabajar con ella.',
    'La carga es tan suave que hasta los iconos parecen relajados.',
    'La plataforma se siente como si tuviera un sistema operativo de superhéroe.',
    'La sesión se comporta mejor que un participante puntual.',
    'Los datos se sincronizan como si no hubiera hecho falta ni un café.',
    'La app se ve tan sana que parece lista para la fase real.',
    'La experiencia funciona con claridad, rapidez y cero drama.',
    'La web hace clics con la confianza de un administrador experimentado.',
    'La demo está tan estable que parece versión final en chándal.',
    'La app responde como si conociera todos los casos de uso a la perfección.',
    'Este panel está funcionando mejor que un calendario bien organizado.',
    'La interfaz va tan intacta que no se nota ni la presión del trabajo.',
    'La web está tan bien que los errores se han pedido vacaciones.',
    'Los formularios parecen obedecer a la perfección.',
    'La navegación se siente tan limpia que casi parece una promesa.',
    'Este entorno funciona con orden, clase y buen humor.',
    'La app está tan preparada que casi parece un caso de éxito ya cerrado.',
    'Todo va bien, y además con estilo.',
    'La web responde como si llevase una semana entrenando en productividad.',
    'La interfaz no solo funciona: además hace que todo se vea más fácil.',
    'La app está tan estable que hasta la paciencia tiene premio.',
    'Se siente muy bien cuando la web hace todo sin protestar.',
    'La plataforma corre como si llevase un buen diagnóstico técnico.',
    'Los módulos se abren con tal suavidad que da gusto verlos.',
    'La web va tan bien que hasta los cambios se sienten seguros.',
    'No hay fallos, no hay ruido, solo buena energía digital.',
    'La app se comporta con la calma de quien sabe exactamente qué está haciendo.',
    'Cada pantalla responde como si hubiera hecho bien los deberes.',
    'La plataforma está funcionando tan bien que casi parece un simulacro de éxito.',
    'La experiencia es clara, rápida y sin sustos.',
    'La web hace su trabajo con más estilo que una reunión bien preparada.',
    'La demo va tan bien que el futuro parece venir con buen pie.',
    'La app funciona con tanta soltura que casi da pena cerrar la pestaña.',
    'Todo está en su sitio y nadie se ha perdido por el camino.',
    'La web demuestra que el flujo principal funciona como debe.',
    'No hay necesidad de improvisar: la app está en su mejor momento.',
    'La plataforma responde con solvencia, orden y una sonrisa.',
  ],
  AVERAGE: [
    'Todo marcha, aunque aún hay un pequeño ruido de fondo.',
    'La web funciona, pero todavía le falta ese último detalle pulido.',
    'No va mal; solo necesita una segunda pasada para quedar más fina.',
    'La app responde bien, aunque no es todavía la versión más elegante del planeta.',
    'Funciona con normalidad, pero hay margen para que se sienta más robusta.',
    'La web está estable, aunque todavía tiene una pequeña resaca de demo.',
    'Todo responde, pero con un toque de “aún estamos afinando”.',
    'La plataforma va bien, aunque no está todavía en modo récord mundial.',
    'No está mal; simplemente lleva la calma de una versión beta con mucho potencial.',
    'La navegación funciona, pero algunos detalles todavía necesitan más mimo.',
    'La app está operativa, aunque aún no ha hecho la entrega final del estilo.',
    'Va bien, pero todavía parece una versión que quiere mejorar su sonrisa.',
    'La web responde, aunque con una pequeña sensación de “vamos poco a poco”.',
    'Todo tiene orden, pero aún hay hueco para darle un toque más premium.',
    'La aplicación cumple, aunque sin exagerar ni ganar premios todavía.',
    'Se mueve con normalidad, pero pide un toque más firme en algunos detalles.',
    'La plataforma está funcionando, y eso ya es buena noticia.',
    'No es perfecta, pero sí útil, clara y bastante capaz.',
    'La web va bien, aunque todavía parece estar ajustando su identidad.',
    'Los elementos responden, pero aún falta un poco de pulido visual.',
    'Funciona sin drama; solo necesita un poco más de brillo.',
    'Está viva, estable y útil, aunque por ahora parece una demo con aspiraciones.',
    'La experiencia es aceptable y funcional, sin llegar al nivel “wow” todavía.',
    'Todo sigue funcionando, aunque con esa energía de “estoy aprendiendo”.',
    'No hay grandes errores, pero la sensación aún no es del todo final.',
    'La app va en buen camino, con algunos detalles pendientes de ajuste.',
    'No está fallando, solo está en fase de afinación y mejora.',
    'La web hace bien su trabajo, aunque todavía se le nota el carácter beta.',
    'Todo está operativo, con un poco de margen para ganar expresividad.',
    'La app funciona, aunque todavía no ha llegado a su versión más refinada.',
    'Buen comportamiento general, pero aún no está del todo “lista para la portada”.',
    'No hay caos, solo un pequeño paso más para sentirse premium.',
    'La plataforma responde bien, aunque todavía guarda un poco de la esencia demo.',
    'La experiencia es correcta, con un funcionamiento aceptable y sin grandes problemas.',
    'La versión funciona, pero aún conserva algo del carácter de prototipo.',
    'Las pantallas responden, aunque con un toque menos elegante del que se quiere.',
    'La web está operativa y útil; ahora solo falta pulir la sensación final.',
    'Tiene buen avance, pero todavía le falta un poco más de brillo.',
    'La app está en línea, aunque con ciertos detalles de una versión emergente.',
    'Todo parece correcto, pero todavía hay espacio para mejorar la experiencia.',
    'No va mal; solo necesita más estilo y menos “demosa”.',
    'La funcionalidad está integrada, aunque no siempre parece totalmente definitiva.',
    'La plataforma cumple, pero se siente más “en proceso” que “lista”.',
    'La web responde bien, aunque con ese aire de “todavía estoy en construcción”.',
    'No hay tragedia, solo un toque de afinación para quedar más redondo.',
    'La app se mantiene estable, pero todavía tiene que ganar algo de personalidad.',
    'Funciona y cumple, pero aún no está en su mejor versión visual.',
    'La demo está activa y razonablemente bien, aunque no del todo pulida.',
    'Todo avanza sin crisis; simplemente falta terminar de darle ese punto final.',
    'La web no falla, pero tampoco parece todavía “terminada de verdad”.',
    'La experiencia es buena, con posibilidades de mejorar bastante todavía.',
    'Rinde bien, y con un poco más de cuidado quedará mucho mejor.',
    'La app va bien, con buen funcionamiento general y algunos detalles por afinación.',
    'Está en un punto sano, aunque aún no es una obra cerrada.',
  ],
  FAIL: [
    'La web se ha quedado en modo “pase por aquí y no vuelvas”.',
    'La app ha decidido hacer su propio drama y no responder como debería.',
    'Parece que algún botón ha tomado el día libre sin avisar.',
    'La navegación está dando señales de que hoy no quiere trabajar.',
    'El sistema ha entrado en una fase muy creativa de fallos y dudas.',
    'La plataforma ha decidido que hoy es un buen día para desconectarse.',
    'Algo está fallando con más estilo que una reunión improvisada.',
    'La app está respondiendo con esa energía de “yo no he hecho mi parte”.',
    'Hay varios puntos que necesitan una revisión urgente antes de seguir.',
    'La web está funcionando como si hubiera olvidado su objetivo principal.',
    'La experiencia está un poco tocada y necesita una recuperación rápida.',
    'Parece que algunas pantallas han decidido hacer huelga.',
    'La app no está en su mejor momento; hay que darle una revisión seria.',
    'La interfaz está respondiendo con más dudas que certezas.',
    'La plataforma tiene varios sintomas de “necesita mantenimiento”.',
    'Hoy la web está más nerviosa que un voluntario con la agenda llena.',
    'La demo parece tener varios problemas a la vez y no quiere confesarlos.',
    'Los elementos están respondiendo con poca coordinación.',
    'Parece que varios procesos han decidido que hoy no es su día.',
    'La web anda con dudas, errores y bastante mala vibra.',
    'Hay varios fallos que conviene solucionar antes de seguir presumiendo.',
    'La plataforma está casi en modo accidente de tráfico digital.',
    'Algo no está bien en el flujo principal y hace falta revisarlo.',
    'La app parece estar luchando contra sí misma.',
    'La carga y la respuesta no están a la altura que deberían.',
    'La experiencia no está del todo sana y necesita atención.',
    'La interfaz está un poco rara, como si hubiera tomado café de más.',
    'Hay varios puntos donde la lógica parece no estar en casa.',
    'La web tiene más fallos que un cronómetro de feria.',
    'El comportamiento actual no inspira confianza ni tranquilidad.',
    'La plataforma está operando con demasiadas dudas y poca estabilidad.',
    'A veces parece que la app no sabe muy bien qué hacer con la información.',
    'Hay varios síntomas de mala salud en la navegación.',
    'La demo está más rota que una mesa de madera en una mudanza.',
    'La app no está respondiendo con la claridad que se espera.',
    'Actualmente hay más errores que solución en el flujo principal.',
    'La web necesita una revisión urgente para dejar de dar sustos.',
    'La página está respondiendo de forma inconsistente y poco fiable.',
    'Se nota que hay varios puntos sin terminar o sin comprobar.',
    'La plataforma está más insegura que un usuario con contraseñas repetidas.',
    'La app parece estar en fase de “no me quiero mover todavía”.',
    'La funcionalidad no está teniendo un rendimiento serio.',
    'La web necesita atención inmediata antes de seguir avanzando.',
    'La experiencia actual no es la más fiable ni la más tranquila.',
    'Hay varios síntomas de que algo ajeno a la app está afectando al flujo.',
    'Se percibe más problemas de lo que debería haber en una demo.',
    'La navegación necesita arreglo porque no está segura ni estable.',
    'La app está en modo de supervivencia, no de productividad.',
    'La plataforma ha decidido ponerle obstáculos a la usabilidad.',
    'Hoy la app parece haber olvidado que tiene que funcionar.',
    'La estabilidad del sistema no está al nivel deseado para seguir.',
    'La web necesita revisión, arreglo y un poco más de calma.',
    'La capa funcional está dando señales de que precisa ayuda urgente.',
    'La app necesita una revisión profunda antes de seguir valorando su calidad.',
    'La experiencia actual no inspire confianza ni tranquilidad.',
  ],
} as const;

export function Topbar() {
  const { user, signOut, demoMode } = useAppContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const status = demoMode ? 'GOOD' : 'AVERAGE';
  const isHome = location.pathname === '/' || location.pathname === '/inicio';
  const isProfile = location.pathname === '/profile';

  const statusKey = status as keyof typeof statusMessages;
  const randomText = useMemo(
    () => statusMessages[statusKey][Math.floor(Math.random() * statusMessages[statusKey].length)],
    [statusKey],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const handleSignOut = () => {
    setMenuOpen(false);
    signOut();
  };

  return (
    <header className="topbar">
      <div className="topbar-title">
        <div className="brand-mark brand-mark-small">InfoAc</div>
        <h1>InfoActivities</h1>
      </div>

      <div className="topbar-status-group">
        <span className={`status-badge status-badge-inline ${status.toLowerCase()}`}>ESTADO: {status}</span>
        <div className="topbar-status-copy">
          <div className="topbar-status-message">{randomText}</div>
          <div className="status-demo">WEB DEMO</div>
        </div>
      </div>

      <div className="topbar-actions">
        <div className="profile-menu" ref={menuRef}>
          <button
            type="button"
            className="profile-summary"
            onClick={() => setMenuOpen((current) => !current)}
            aria-expanded={menuOpen}
            aria-label="Abrir menú del perfil"
          >
            {user.avatarUrl ? (
              <img className="avatar-image" src={user.avatarUrl} alt={user.fullName} />
            ) : (
              <div className="avatar-circle">{getInitials(user.fullName)}</div>
            )}
            <div className="profile-summary-text">
              <strong>{user.fullName}</strong>
              <small>{user.email}</small>
            </div>
            <ChevronDown size={16} />
          </button>

          {menuOpen && (
            <div className="profile-dropdown" role="menu" aria-label="Menú del perfil">
              <Link to="/" onClick={() => setMenuOpen(false)} className={isHome ? 'menu-item-active' : ''}>
                <span className={`menu-indicator ${isHome ? 'active' : ''}`} aria-hidden="true" />
                <LayoutDashboard size={16} />
                Inicio
              </Link>
              <Link to="/profile" onClick={() => setMenuOpen(false)} className={isProfile ? 'menu-item-active' : ''}>
                <span className={`menu-indicator ${isProfile ? 'active' : ''}`} aria-hidden="true" />
                <UserCircle2 size={16} />
                Mi perfil
              </Link>
              <button type="button" onClick={handleSignOut} className="logout-button">
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
