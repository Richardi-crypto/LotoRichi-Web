import {
  supabase,
  supabaseParticipant,
  supabaseOrganizer
} from '../config/supabase.js';

const $ = (selector) => document.querySelector(selector);
const roleList = $('#role-list');
const authBox = $('#auth-box');
const feedback = $('#feedback');
const connectionStatus = $('#connection-status');
const identityInput = $('#identity');
const passwordInput = $('#password');
const loginButton = $('#login-button');

let selectedRole = null;

const DEMO_MODE = false;
const PARTICIPANT_DEMO_MODE = true;

let recoveryAuthClient = supabase;

function showRecoveryForm(authClient) {
  recoveryAuthClient = authClient;

  $('#auth-title').textContent = 'Restablecer contraseña';
  $('#auth-description').textContent =
    'Ingresa tu nueva contraseña y confírmala.';

  $('#login-form').classList.add('hidden');

  // Evitar duplicar el formulario
  const previousForm = $('#recovery-form');
  if (previousForm) previousForm.remove();

  const recoveryForm = document.createElement('form');
  recoveryForm.id = 'recovery-form';

  recoveryForm.innerHTML = `
    <label class="field">
      <span>Nueva contraseña</span>
      <input
        id="new-password"
        type="password"
        minlength="8"
        required
        placeholder="Mínimo 8 caracteres"
      >
    </label>

    <label class="field">
      <span>Confirmar contraseña</span>
      <input
        id="confirm-password"
        type="password"
        minlength="8"
        required
        placeholder="Repite la contraseña"
      >
    </label>

    <button class="primary-button" type="submit">
      Guardar nueva contraseña
    </button>
  `;

  $('#login-form').insertAdjacentElement('afterend', recoveryForm);

  recoveryForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const password = $('#new-password').value;
    const confirmation = $('#confirm-password').value;

    if (password.length < 8) {
      showMessage('La contraseña debe tener al menos 8 caracteres.', 'error');
      return;
    }

    if (password !== confirmation) {
      showMessage('Las contraseñas no coinciden.', 'error');
      return;
    }

    const button = recoveryForm.querySelector('button');
    button.disabled = true;
    button.textContent = 'Guardando...';

    try {
      const { error } = await recoveryAuthClient.auth.updateUser({
        password
      });

      if (error) throw error;

      const { error: signOutError } =
        await recoveryAuthClient.auth.signOut();

      if (signOutError) throw signOutError;

      recoveryForm.remove();
      $('#login-form').classList.remove('hidden');

      $('#auth-title').textContent = 'Ingresa tus credenciales';
      $('#auth-description').textContent =
        'Tu contraseña fue actualizada. Ya puedes ingresar.';

      passwordInput.value = '';

      showMessage(
        '¡Contraseña actualizada correctamente! Ya puedes ingresar.',
        'success'
      );

    } catch (error) {
      console.error('Error al actualizar contraseña:', error);
      showMessage(error.message, 'error');

      button.disabled = false;
      button.textContent = 'Guardar nueva contraseña';
    }
  });

  showMessage('Establece tu nueva contraseña.', 'success');
}


// Detectar recuperación de contraseña e invitaciones de Supabase
function listenForPasswordRecovery(authClient, role) {
  authClient.auth.onAuthStateChange((event, session) => {
    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, '')
    );

    const searchParams = new URLSearchParams(
      window.location.search
    );

    const isInvitation =
      hashParams.get('type') === 'invite' ||
      searchParams.get('type') === 'invite';

    const isPasswordRecovery = event === 'PASSWORD_RECOVERY';

    const isInvitationSession =
      isInvitation &&
      !!session &&
      (event === 'SIGNED_IN' || event === 'INITIAL_SESSION');

    if (!session || (!isPasswordRecovery && !isInvitationSession)) {
      return;
    }

    selectedRole = role;

    roleList.classList.add('hidden');
    authBox.classList.remove('hidden');

    $('#selected-role-label').textContent =
      `${isInvitationSession ? 'ACTIVACIÓN' : 'RECUPERACIÓN'} · ${roleNames[role].toUpperCase()}`;

    identityInput.value = session.user.email || '';

    showRecoveryForm(authClient);
  });
}

listenForPasswordRecovery(supabaseOrganizer, 'organizer');
listenForPasswordRecovery(supabase, 'platform_admin');

const roleNames = {
  platform_admin: 'Administrador',
  organizer: 'Organizador',
  participant: 'Participante'
};

const roleRoutes = {
  platform_admin: './administrador.html',
  organizer: './organizador.html',
  participant: './participante.html'
};


async function getValidAccess(authClient, expectedRole) {
  const { data: { session }, error: sessionError } =
    await authClient.auth.getSession();

  if (sessionError) throw sessionError;

  const user = session?.user;
  if (!user || user.is_anonymous) return false;

  const { data: profile, error: profileError } = await authClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile) return false;

  if (expectedRole === 'platform_admin') {
    return profile.role === 'platform_admin';
  }

  if (
    profile.role !== 'organizer' &&
    profile.role !== 'platform_admin'
  ) {
    return false;
  }

  const { data: organizer, error: organizerError } =
    await authClient
      .from('organizers')
      .select('id, account_status')
      .eq('user_id', user.id)
      .maybeSingle();

  if (organizerError) throw organizerError;

  return !!organizer && organizer.account_status === 'active';
}

async function updateRoleCards() {
  try {
    const [isAdmin, isOrganizer, participantResult] =
      await Promise.all([
        getValidAccess(supabase, 'platform_admin'),
        getValidAccess(supabaseOrganizer, 'organizer'),
        supabaseParticipant.auth.getSession()
      ]);

    const hasParticipantSession =
      !!participantResult.data?.session?.user;

      console.log('DIAGNÓSTICO LOTORICHI:', {
        isAdmin,
        isOrganizer,
        hasParticipantSession
      });

    const showAll = isAdmin || (!isOrganizer && !hasParticipantSession);

    roleList.querySelector('[data-role="platform_admin"]').hidden =
      !showAll;

    roleList.querySelector('[data-role="organizer"]').hidden =
      !showAll && !isOrganizer;

    roleList.querySelector('[data-role="participant"]').hidden =
      !showAll && !isOrganizer && !hasParticipantSession;

  } catch (error) {
    console.error('Error detectando accesos:', error);
  }
}


function showMessage(message, type = '') {
  feedback.textContent = message;
  feedback.className = `feedback ${type}`.trim();
}

function setBusy(busy) {
  loginButton.disabled = busy;
  loginButton.textContent = busy ? 'Ingresando…' : 'Ingresar';
}

function normalizePeruPhone(value) {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) return `+51${digits}`;
  if (digits.length === 11 && digits.startsWith('51')) return `+${digits}`;
  return null;
}

async function testConnection() {
  try {
    const { error } = await supabase.from('profiles').select('id').limit(1);
    if (error) throw error;
    connectionStatus.textContent = 'Conexión con LOTORICHI establecida';
    connectionStatus.previousElementSibling.style.background = 'var(--success)';
  } catch (error) {
    console.error('Conexión Supabase:', error);
    connectionStatus.textContent = 'Conexión pendiente: revisa la configuración de Supabase';
    connectionStatus.previousElementSibling.style.background = 'var(--danger)';
  }
}


roleList.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-role]');
  if (!button) return;

  selectedRole = button.dataset.role;

  // ACCESO ANÓNIMO PARA PARTICIPANTES
  if (selectedRole === 'participant') {
    button.disabled = true;
    showMessage('Creando acceso de participante...', 'success');

    try {
      const { data: sessionData, error: sessionError } =
        await supabaseParticipant.auth.getSession();

      if (sessionError) throw sessionError;

      const existingUser = sessionData.session?.user;

      if (existingUser?.is_anonymous) {
        window.location.replace('./participante.html');
        return;
      }

      if (existingUser) {
        const { error: signOutError } =
          await supabaseParticipant.auth.signOut();

        if (signOutError) throw signOutError;
      }

      const { data, error } =
        await supabaseParticipant.auth.signInAnonymously();

      if (error) throw error;

      if (!data.user || !data.session) {
        throw new Error('No se pudo crear la sesión de participante.');
      }

      sessionStorage.removeItem('lotorichi_demo_role');
      sessionStorage.removeItem('lotorichi_demo_identity');

      showMessage('Acceso creado correctamente.', 'success');
      window.location.replace('./participante.html');

    } catch (error) {
      console.error('Error en acceso anónimo:', error);

      showMessage(
        error.message || 'No se pudo crear el acceso de participante.',
        'error'
      );

      button.disabled = false;
    }

    return;
  }

  // ACCESO NORMAL PARA ADMINISTRADOR Y ORGANIZADOR
  $('#selected-role-label').textContent =
    `ACCESO · ${roleNames[selectedRole].toUpperCase()}`;

  const label = $('#identity-label');

  $('#auth-description').textContent =
    'Ingresa tu correo electrónico o usuario y tu contraseña.';

  label.textContent = 'Correo electrónico o usuario';
  identityInput.type = 'text';
  identityInput.inputMode = 'text';
  identityInput.autocomplete = 'username';
  identityInput.placeholder = 'Tu correo electrónico o usuario';
  identityInput.removeAttribute('maxlength');

  identityInput.value = '';
  passwordInput.value = '';

  roleList.classList.add('hidden');
  authBox.classList.remove('hidden');

  $('#auth-title').textContent = 'Ingresa tus credenciales';
  showMessage('');
  identityInput.focus();
});

$('#back-button').addEventListener('click', () => {
  selectedRole = null;
  authBox.classList.add('hidden');
  roleList.classList.remove('hidden');
  showMessage('');
});

$('#toggle-password').addEventListener('click', () => {
  const reveal = passwordInput.type === 'password';
  passwordInput.type = reveal ? 'text' : 'password';
  $('#toggle-password').textContent = reveal ? 'Ocultar' : 'Mostrar';
});

$('#forgot-password').addEventListener('click', async () => {
  if (!selectedRole) {
    showMessage('Selecciona primero tu perfil.', 'error');
    return;
  }

  const email = identityInput.value.trim();

  if (!email || !email.includes('@')) {
    showMessage(
      'Primero ingresa tu correo electrónico.',
      'error'
    );
    identityInput.focus();
    return;
  }

  const authClient = selectedRole === 'organizer'
    ? supabaseOrganizer
    : supabase;

  const recoveryButton = $('#forgot-password');

  recoveryButton.disabled = true;
  recoveryButton.textContent = 'Enviando correo...';

  try {
  const redirectTo =
    'https://richardi-crypto.github.io/LotoRichi-Web/index.html';

  const { error } = await authClient.auth.resetPasswordForEmail(
    email,
    { redirectTo }
  );

  if (error) throw error;

  showMessage(
    'Si la cuenta existe, recibirás un correo con el enlace para restablecer tu contraseña. Revisa también Spam.',
    'success'
  );

  } catch (error) {

    console.error('Error al solicitar recuperación:', error);

    showMessage(
      error.message || 'No se pudo enviar el correo de recuperación.',
      'error'
    );

  } finally {
    recoveryButton.disabled = false;
    recoveryButton.textContent = '¿Olvidaste tu contraseña?';
  }
});

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedRole) return;
  
if (DEMO_MODE) {
    const identity = identityInput.value.trim();

  if (!identity) {
    showMessage('Ingresa tu correo electrónico o usuario.', 'error');
    return;
  }

  sessionStorage.setItem('lotorichi_demo_role', selectedRole);
  sessionStorage.setItem('lotorichi_demo_identity', identity);

  showMessage(`Acceso de demostración: ${roleNames[selectedRole]}.`, 'success');
  window.location.replace(roleRoutes[selectedRole]);
  return;
}

   let credentials;

  const email = identityInput.value.trim();

  if (!email || !email.includes('@')) {
    showMessage('Ingresa un correo electrónico válido.', 'error');
    return;
  }

  credentials = {
    email: email,
    password: passwordInput.value
  };

  setBusy(true);
  showMessage('Validando tus credenciales…');

  
try {

 // ACCESO REAL MEDIANTE SUPABASE
// Cada tipo de usuario utiliza su propia sesión.
const authClient = selectedRole === 'organizer'
  ? supabaseOrganizer
  : supabase;

const { data, error } =
  await authClient.auth.signInWithPassword(credentials);

if (error) throw error;
if (!data.user) {
  throw new Error('No se pudo identificar la cuenta.');
}

const { data: profile, error: profileError } = await authClient
  .from('profiles')
  .select('role')
  .eq('id', data.user.id)
  .maybeSingle();

if (profileError) throw profileError;

if (!profile) {
  await authClient.auth.signOut();
  throw new Error(
    'La cuenta no tiene un perfil LOTORICHI habilitado. Contacta al administrador.'
  );
}

let destinationRole = selectedRole;

if (selectedRole === 'organizer') {
  if (profile.role !== 'organizer' && profile.role !== 'platform_admin') {
    await authClient.auth.signOut();
    throw new Error('Esta cuenta no tiene permisos para ingresar al panel de organizador.');
  }

  const { data: organizer, error: organizerError } = await authClient
    .from('organizers')
    .select('id, account_status')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (organizerError) throw organizerError;

  if (!organizer || organizer.account_status !== 'active') {
    await authClient.auth.signOut();
    throw new Error('Tu cuenta no tiene una ficha organizadora activa. Contacta al administrador.');
  }

} else if (profile.role !== selectedRole) {
  await authClient.auth.signOut();
  throw new Error(
    `Esta cuenta no tiene el perfil de ${roleNames[selectedRole]}. Selecciona el perfil correcto.`
  );
}

showMessage(
  `Acceso correcto. Abriendo ${roleNames[destinationRole]}…`,
  'success'
);

window.location.replace(roleRoutes[destinationRole]);

} catch (error) {
  console.error('Error de acceso:', error);
  showMessage(error.message || 'No se pudo iniciar sesión. Verifica tus datos e inténtalo nuevamente.', 'error');

} finally {
  setBusy(false);
}
});


testConnection();

updateRoleCards();
