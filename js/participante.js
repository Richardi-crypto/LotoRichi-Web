
    import { supabaseParticipant as supabase } from '../config/supabase.js';

    const DEMO_MODE =
      sessionStorage.getItem('lotorichi_demo_role') === 'participant';

    const $ = (selector) => document.querySelector(selector);
    const raffleId = new URLSearchParams(window.location.search).get('rifa');

    // ==========================================
    // CÁLCULO DE PROMOCIONES
    // ==========================================

    function calculatePromotionTotal(quantity, individualPrice, enabled, promotions) {
      const promotion = enabled
        ? promotions.find(item => Number(item.quantity) === quantity)
        : null;

      return promotion
        ? Number(promotion.promotional_price)
        : quantity * Number(individualPrice);
    }

    function getNextPromotion(quantity, enabled, promotions) {
      if (!enabled) return null;

      return promotions
        .filter(item => Number(item.quantity) > quantity)
        .sort((a, b) => Number(a.quantity) - Number(b.quantity))[0] || null;
    }

    // MOSTRAR U OCULTAR RESUMEN DEL PARTICIPANTE
    const summaryButton = $('#toggle-summary-button');
    const participantSummary = $('#participant-summary');

    summaryButton.addEventListener('click', () => {
      const isHidden = participantSummary.classList.toggle('hidden');

      summaryButton.textContent = isHidden
        ? 'Ver mi resumen'
        : 'Ocultar resumen';
    });

    let currentParticipantId = null;

    let participantReservationsData = [];

    let currentParticipantProfile = null;

    async function loadParticipantPanel() {

    // ABRIR PERFIL DESDE EL MENÚ
      const profileNavLink = document.querySelector('.profile-nav-link');
      const participantProfile = document.getElementById('participant-profile');
      const closeProfileButton = document.getElementById('close-participant-profile');

        if (closeProfileButton) {
            closeProfileButton.addEventListener('click', () => {
                participantProfile.classList.add('hidden');
                participantProfile.style.display = '';
            });
        }
      if (profileNavLink && participantProfile) {
        profileNavLink.addEventListener('click', event => {
            event.preventDefault();

            const isOpening = participantProfile.classList.contains('hidden');

            participantProfile.classList.toggle('hidden');
            participantProfile.style.display = '';

            if (closeProfileButton) {
                closeProfileButton.classList.toggle(
                    'hidden',
                    !isOpening || participantProfile.classList.contains('participant-profile-onboarding')
                );
            }

            if (isOpening) {
                participantProfile.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    }    

    // GUARDAR PERFIL DEL PARTICIPANTE
    const participantProfileForm = document.getElementById('participant-profile-form');

    if (participantProfileForm && !DEMO_MODE) {
        participantProfileForm.addEventListener('submit', async event => {
            event.preventDefault();

            const firstName = document.getElementById('profile-first-name').value.trim();
            const lastName = document.getElementById('profile-last-name').value.trim();
            const countryCode = document.getElementById('profile-phone-country').value;
            const phoneNumber = document.getElementById('profile-phone').value.replace(/\D/g, '');
            const phone = `${countryCode}${phoneNumber}`;

            const feedback = document.getElementById('profile-feedback');
            const status = document.getElementById('profile-status');
            const button = document.getElementById('save-participant-profile');

            if (!firstName || !lastName || !phoneNumber) {
                feedback.textContent = 'Completa tus nombres, apellidos y teléfono.';
                return;
            }

            button.disabled = true;
            button.textContent = 'Guardando datos...';
            feedback.textContent = '';

            try {
                const { data, error } = await supabase
                    .schema('lotorichi')
                    .rpc('guardar_perfil_participante', {
                        p_first_name: firstName,
                        p_last_name: lastName,
                        p_phone: phone
                    });

                if (error) throw error;

                if (!data || data.ok !== true) {
                    throw new Error('No se pudo confirmar el guardado del perfil.');
                }

                status.textContent = 'Datos guardados';
                feedback.textContent = 'Tus datos se guardaron correctamente.';
                const participantProfile = document.getElementById('participant-profile');

                if (participantProfile?.classList.contains('participant-profile-onboarding')) {
                    participantProfile.classList.remove('participant-profile-onboarding');
                    participantProfile.classList.add('hidden');
                    participantProfile.style.display = 'none';
                }

                currentParticipantProfile = {
                    first_name: firstName,
                    last_name: lastName,
                    phone: phone
                };
               
            } catch (error) {
                console.error('Error al guardar el perfil:', error);
                feedback.textContent = error.message || 'No se pudieron guardar tus datos.';
            } finally {
                button.disabled = false;
                button.textContent = 'Continuar a las rifas';
            }
        });
    }

    // MODO DEMOSTRACIÓN: no consulta ni modifica Supabase.
    if (DEMO_MODE) {
      const identity =
        sessionStorage.getItem('lotorichi_demo_identity');


      // RECUPERAR PARTICIPACIONES GUARDADAS EN DEMO
      let participations = [];

      try {
        participations = JSON.parse(
          localStorage.getItem('lotorichi_demo_reservations') || '[]'
        );
      } catch (error) {
        console.error('Error al recuperar participaciones Demo:', error);
      }

    // LEER RIFAS PUBLICADAS DESDE SUPABASE

    let raffleRows = [];
    let raffleError = null;

    // MODO DEMOSTRACIÓN: recuperar rifas guardadas en el navegador
    if (DEMO_MODE) {
      try {
        const demoRaffles = JSON.parse(
          localStorage.getItem('lotorichi_demo_raffles') || '[]'
        );

        raffleRows = demoRaffles
          .filter(raffle => raffle.status === 'published')
          .map(raffle => ({
            id: raffle.id,
            title: raffle.title,
            main_image_url: raffle.imageUrl || null,
            prize_description: raffle.prizeDescription,
            currency: 'PEN',
            number_quantity: raffle.quantity,
            ticket_price: raffle.price,
            reservation_minutes: raffle.reservationMinutes,
            draw_at: raffle.drawAt,
            status: raffle.status
          }));
      } catch (error) {
        raffleError = error;
        console.error('Error al recuperar rifas de demostración:', error);
      }

    // MODO REAL: consultar Supabase
} else {
  let raffleQuery = supabase
    .schema('lotorichi')
    .from('raffles')
    .select(`
      id,
      organizer_id,
      title,
      main_image_url,
      prize_description,
      currency,
      number_quantity,
      ticket_price,
      reservation_minutes,
      draw_at,
      status
    `)
    .eq('status', 'published')
    .order('created_at', { ascending: false });

  // Si el enlace contiene el ID, cargar solamente esa rifa.
  if (raffleId) {
    raffleQuery = raffleQuery.eq('id', raffleId);
  }

  const result = await raffleQuery;

  raffleRows = result.data || [];
  raffleError = result.error;
}

    if (raffleError) {
      console.error('Error al cargar rifas desde Supabase:', raffleError);
      $('#available-raffles-list').innerHTML =
        '<p>No se pudieron cargar las rifas. Revisa la conexión.</p>';
      return;
    }

    const publishedRaffles = (raffleRows || []).map(raffle => ({
      id: raffle.id,
      organizerId: raffle.organizer_id,
      title: raffle.title,
      prizeDescription: raffle.prize_description,
      quantity: raffle.number_quantity,
      price: raffle.ticket_price,
      currency: raffle.currency,
      drawAt: raffle.draw_at,
      imageUrl: raffle.main_image_url,
      reservationMinutes: raffle.reservation_minutes,
      status: raffle.status
    }));

        // MOSTRAR RIFAS DISPONIBLES
        const availableRaffles = $('#available-raffles-list');

        if (publishedRaffles.length === 0) {
          availableRaffles.innerHTML =
            '<p class="muted">Todavía no hay rifas publicadas.</p>';

        } else {
          availableRaffles.innerHTML = publishedRaffles.map((raffle, index) => {
            const title = String(raffle.title || 'Rifa')
              .replace(/[&<>"']/g, char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
              })[char]);

            const drawDate = raffle.drawAt
              ? new Date(raffle.drawAt).toLocaleDateString('es-PE')
              : 'Por confirmar';

            return `
      <article class="metric-card raffle-public-card">
        <div class="raffle-card-layout">

          <div class="raffle-card-image">
            ${
              raffle.imageUrl
                ? `<img src="${raffle.imageUrl}" alt="${title}">`
                : `<div class="raffle-image-placeholder">Imagen del premio</div>`
            }
          </div>

          <div class="raffle-card-content">
            <span class="status-tag active">Publicada</span>
            <h3>${title}</h3>

            <div class="raffle-prize">
              <span>PREMIO PRINCIPAL</span>
              <h2>${raffle.prizeDescription || 'Premio por anunciar'}</h2>
            </div>

            <div class="raffle-info-row">
              <p>S/ ${Number(raffle.price).toFixed(2)} por número</p>
              <p>Sorteo: ${drawDate}</p>
            </div>

            <button
              type="button"
              class="primary-button"
              data-select-raffle="${index}">
              Elegir números
            </button>
          </div>

        </div>
      </article>
    `;
          }).join('');
        }
        
        // SELECTOR DE NÚMEROS
        const numberModal = $('#number-selector-modal');
        const numberGrid = $('#number-grid');
        const selectedCount = $('#selected-number-count');
        const selectedTotal = $('#selected-number-total');

        let currentRaffle = null;
        let selectedNumbers = [];

        let promotionsEnabled = false;
        let rafflePromotions = [];
        let availableNumbers = [];
        let dismissedPromotionForCount = null;
        let refreshNumberPage = () => {};

        // ABRIR UNA RIFA
    availableRaffles.querySelectorAll('[data-select-raffle]').forEach(button => {
      button.addEventListener('click', async () => {
      console.log('PRUEBA: SE EJECUTÓ EL EVENTO VER NÚMEROS');

        // Estas instrucciones ya las colocaste correctamente
        const index = Number(button.dataset.selectRaffle);
        currentRaffle = publishedRaffles[index];
    selectedNumbers = [];

    promotionsEnabled = false;
    rafflePromotions = [];
    availableNumbers = [];
    dismissedPromotionForCount = null;

    if (!DEMO_MODE) {
      try {
        const { data: settings, error: settingsError } = await supabase
          .schema('lotorichi')
          .from('raffle_promotion_settings')
          .select('promotions_enabled, promotion_mode')
          .eq('raffle_id', currentRaffle.id)
          .maybeSingle();

        if (settingsError) throw settingsError;
            console.log('DIAGNÓSTICO CONFIGURACIÓN PROMOCIONES:', {
          raffleId: currentRaffle.id,
          settings,
          settingsError
        });

        promotionsEnabled = settings?.promotions_enabled === true;

        if (promotionsEnabled) {
          const { data: promotions, error: promotionsError } = await supabase
            .schema('lotorichi')
            .from('raffle_promotions')
            .select('quantity, promotional_price, is_active')
            .eq('raffle_id', currentRaffle.id)
            .eq('is_active', true)
            .order('quantity', { ascending: true });

          if (promotionsError) throw promotionsError;
                console.log('DIAGNÓSTICO LISTA PROMOCIONES:', {
            raffleId: currentRaffle.id,
            promotions,
            promotionsError
          });

          rafflePromotions = promotions || [];
        }
      } catch (error) {
        console.error('Error al cargar promociones:', error);
        promotionsEnabled = false;
        rafflePromotions = [];
      }
    }

        $('#number-selector-title').textContent =
          `Números de ${currentRaffle.title}`;
                
    const normalizeNumber = value =>
      String(value).replace(/^0+/, '') || '0';


    // LEER LOS ESTADOS REALES DESDE LAS TABLAS LOTORICHI
    const reservationStates = new Map();

    const { data: raffleReservations, error: reservationsError } = await supabase
      .schema('lotorichi')
      .from('reservations')
      .select('id, status, expires_at')
      .eq('raffle_id', currentRaffle.id);

    if (reservationsError) {
      console.error('Error al consultar reservas de la rifa:', reservationsError);
      alert('No se pudieron actualizar los números. Intenta nuevamente.');
      return;
    }

    const reservationIds = (raffleReservations || []).map(item => item.id);

    // CONSULTAR LOS ESTADOS DIRECTOS DE TODOS LOS NÚMEROS DE LA RIFA
    const { data: raffleNumberRows, error: raffleNumbersError } = await supabase
      .schema('lotorichi')
      .from('raffle_numbers')
      .select('id, number_value, status')
      .eq('raffle_id', currentRaffle.id);

    if (raffleNumbersError) {
      console.error('Error al consultar estados de números:', raffleNumbersError);
      alert('No se pudieron consultar los estados de los números.');
      return;
    }

    console.log('DIAGNÓSTICO DE NÚMEROS:', {
      raffleId: currentRaffle.id,
      cantidadConsultada: raffleNumberRows?.length,
      numeros23a25: (raffleNumberRows || []).filter(
        item => [23, 24, 25].includes(Number(item.number_value))
      )
    });

    // Los números vendidos deben mostrarse como comprados.
    (raffleNumberRows || []).forEach(item => {
      const number = String(item.number_value).replace(/^0+/, '') || '0';
      const status = String(item.status || '').toLowerCase();

      if (['sold', 'purchased', 'paid', 'confirmed', 'pagado', 'vendido'].includes(status)) {
        reservationStates.set(number, 'purchased');
      }
    });

    if (reservationIds.length > 0) {
      const { data: paymentRows, error: paymentsError } = await supabase
        .schema('lotorichi')
        .from('payments')
        .select('reservation_id, status, created_at')
        .in('reservation_id', reservationIds)
        .order('created_at', { ascending: false });

      if (paymentsError) {
        console.error('Error al consultar pagos:', paymentsError);
        alert('No se pudieron actualizar los pagos.');
        return;
      }

      const paymentMap = new Map();

      (paymentRows || []).forEach(payment => {
        if (!paymentMap.has(payment.reservation_id)) {
          paymentMap.set(payment.reservation_id, payment.status);
        }
      });

      const { data: reservationNumbers, error: numbersError } = await supabase
        .schema('lotorichi')
        .from('reservation_numbers')
        .select('reservation_id, raffle_number_id')
        .in('reservation_id', reservationIds);

      if (numbersError) {
        console.error('Error al consultar números reservados:', numbersError);
        alert('No se pudieron actualizar los números.');
        return;
      }

      const numberIds = [...new Set(
        (reservationNumbers || []).map(item => item.raffle_number_id)
      )];

      let raffleNumberRows = [];

      const { data, error } = await supabase
      .schema('lotorichi')
      .from('raffle_numbers')
      .select('id, number_value, status')
      .eq('raffle_id', currentRaffle.id);

        if (error) {
          console.error('Error al consultar números de rifa:', error);
          alert('No se pudieron actualizar los números.');
          return;
        }

        raffleNumberRows = data || [];

      const numberMap = new Map(
        raffleNumberRows.map(item => [item.id, String(item.number_value)])
      );

      const reservationMap = new Map(
        raffleReservations.map(item => [item.id, item])
      );

      (reservationNumbers || []).forEach(item => {
        const reservation = reservationMap.get(item.reservation_id);
        if (!reservation) return;

        const reservationStatus = String(reservation.status || '').toLowerCase();
        const paymentStatus = String(
          paymentMap.get(reservation.id) || ''
        ).toLowerCase();

        const expirationTime = reservation.expires_at
          ? new Date(reservation.expires_at).getTime()
          : null;

        const paymentApproved = [
          'approved', 'paid', 'confirmed'
        ].includes(paymentStatus);

        const isPurchased = [
          'paid', 'confirmed'
        ].includes(reservationStatus) || paymentApproved;

        const paymentUnderReview = paymentStatus === 'pending';

        const isActiveReservation =
          reservationStatus === 'pending' &&
          (
            paymentUnderReview ||
            expirationTime === null ||
            Date.now() < expirationTime
          );

        if (!isPurchased && !isActiveReservation) return;

        const number = numberMap.get(item.raffle_number_id);
        if (number === undefined) return;

        const normalized = String(number).replace(/^0+/, '') || '0';
        const newState = isPurchased ? 'purchased' : 'reserved';
        const existingState = reservationStates.get(normalized);

        // Una compra confirmada prevalece sobre cualquier reserva.
        if (newState === 'purchased' || existingState !== 'purchased') {
          reservationStates.set(normalized, newState);
        }
      });
      // APLICAR LOS ESTADOS DIRECTOS DE raffle_numbers
    (raffleNumberRows || []).forEach(item => {
      const number = String(item.number_value).replace(/^0+/, '') || '0';
      const status = String(item.status || '').toLowerCase();

      if (['sold', 'purchased', 'paid', 'confirmed', 'pagado', 'vendido'].includes(status)) {
        reservationStates.set(number, 'purchased');
      }
    });
    }

    console.table(
      [23, 24, 25].map(numero => ({
        numero,
        estado: reservationStates.get(String(numero)) || 'available'
      }))
    );

    console.log(
      'ESTADOS FINALES DE LOS NÚMEROS:',
      [...reservationStates.entries()]
    );

    const quantity = Number(currentRaffle.quantity);
    availableNumbers = Array.from(
      { length: quantity },
      (_, index) => String(index + 1)
    ).filter(number => !reservationStates.has(number));

    const pageSize = 100;
    let currentPage = 0;

    const renderNumberPage = () => {
      const startIndex = currentPage * pageSize;
      const endIndex = Math.min(startIndex + pageSize, quantity);

      numberGrid.innerHTML = Array.from(
        { length: endIndex - startIndex },
        (_, i) => {
          const number = String(startIndex + i + 1);
          const state = reservationStates.get(number) || '';
          const isSelected = selectedNumbers.includes(number);

          const classes = [
            'number-option',
            state,
            isSelected ? 'selected' : ''
          ].filter(Boolean).join(' ');

          return `
            <button
              type="button"
              class="${classes}"
              data-number="${number}"
              data-number-length="${number.length}"
              ${state ? 'disabled' : ''}>
              ${number}
            </button>
          `;
        }
      ).join('');

      $('#page-indicator').textContent =
        `Página ${currentPage + 1} de ${Math.ceil(quantity / pageSize)}`;

      $('#previous-page').disabled = currentPage === 0;
      $('#next-page').disabled = endIndex >= quantity;
    };

    $('#previous-page').onclick = () => {
      if (currentPage > 0) {
        currentPage--;
        renderNumberPage();
      }
    };

    $('#next-page').onclick = () => {
      if ((currentPage + 1) * pageSize < quantity) {
        currentPage++;
        renderNumberPage();
      }
    };

    renderNumberPage();

    numberModal.classList.remove('hidden');

      selectedCount.textContent = '0';
      selectedTotal.textContent = 'S/ 0.00';

          });
        });

        // SELECCIONAR Y DESELECCIONAR NÚMEROS
        numberGrid.addEventListener('click', event => {
          const button = event.target.closest('[data-number]');

          if (!button || button.disabled) return;

          const number = button.dataset.number;

          if (selectedNumbers.includes(number)) {
            selectedNumbers = selectedNumbers.filter(item => item !== number);
            button.classList.remove('selected');
          } else {
            selectedNumbers.push(number);
            button.classList.add('selected');
          }

          const quantity = selectedNumbers.length;

    selectedCount.textContent = quantity;

    const total = calculatePromotionTotal(
      quantity,
      currentRaffle.price,
      promotionsEnabled,
      rafflePromotions
    );

    selectedTotal.textContent = `S/ ${total.toFixed(2)}`;

    
  let promotionHint = $('#promotion-hint');

  // Buscar si la cantidad actual ya alcanzó una promoción
  const currentPromotion = promotionsEnabled
    ? rafflePromotions.find(item => Number(item.quantity) === quantity)
    : null;

  // Buscar la siguiente promoción disponible
  const nextPromotion = getNextPromotion(
    quantity,
    promotionsEnabled,
    rafflePromotions
  );

  if (quantity === 0 || !promotionsEnabled) {
    promotionHint.innerHTML = '';
  } else if (currentPromotion) {
    const hasNextPromotion = Boolean(nextPromotion);

    promotionHint.innerHTML = `
      <div class="promo-card promo-card--achieved">
        <p class="promo-card__eyebrow">✦ ¡Promoción desbloqueada!</p>
        <p class="promo-card__title">
          ¡Excelente elección! Ya tienes tu precio especial.
        </p>
        <p class="promo-card__description">
          Has alcanzado la oferta de ${currentPromotion.quantity} números.
          ${hasNextPromotion
            ? `¡Todavía puedes conseguir una oferta mayor!`
            : '¡Disfruta de tu precio promocional!'}
        </p>
        <div class="promo-card__offer">
          <span class="promo-card__offer-label">
            ${currentPromotion.quantity} números
          </span>
          <span class="promo-card__price">
            S/ ${Number(currentPromotion.promotional_price).toFixed(2)}
          </span>
        </div>
        ${hasNextPromotion ? `
          <p class="promo-card__description" style="margin-top:10px">
            Agrega ${Number(nextPromotion.quantity) - quantity} más
            y alcanza ${nextPromotion.quantity} números por
            S/ ${Number(nextPromotion.promotional_price).toFixed(2)}.
          </p>
        ` : ''}
      </div>
    `;

  } else if (nextPromotion) {
    const missing = Number(nextPromotion.quantity) - quantity;

    
  promotionHint.innerHTML = `
    <div class="promo-card">
      <p class="promo-card__eyebrow">
        ¡APROVECHA LA OFERTA!
      </p>

      <p class="promo-card__title">
        ¡Solo te faltan ${missing} ${missing === 1 ? 'número' : 'números'}!
      </p>

      <div class="promo-card__offer">
        <span class="promo-card__offer-label">
          <strong class="promo-card__quantity">
            ${nextPromotion.quantity}
          </strong>
          Números por
        </span>

        <span class="promo-card__price">
          S/ ${Number(nextPromotion.promotional_price).toFixed(2)}
        </span>
      </div>
    </div>
  `;

  } else {
    promotionHint.innerHTML = '';
  }

        });

        // CERRAR SELECTOR
        $('#close-number-selector').addEventListener('click', () => {
          numberModal.classList.add('hidden');
          selectedNumbers = [];
        });


    // MODAL DE ELECCIÓN: PAGAR AHORA O RESERVAR
    let selectedPurchaseMode = null;

    const purchaseChoiceModal = $('#purchase-choice-modal');
    const reservationFormModal = $('#reservation-form-modal');

    // Abrir elección después de seleccionar números
    $('#confirm-numbers-button').addEventListener('click', () => {
      if (!currentRaffle || selectedNumbers.length === 0) {
        alert('Selecciona al menos un número.');
        return;
      }

      numberModal.classList.add('hidden');
      purchaseChoiceModal.classList.remove('hidden');
    });

    // Opción 1: pagar ahora
    $('#pay-now-button').addEventListener('click', () => {
      selectedPurchaseMode = 'pay_now';

      purchaseChoiceModal.classList.add('hidden');
      reservationFormModal.classList.remove('hidden');
    });

    // Opción 2: reservar y pagar después
    $('#reserve-later-button').addEventListener('click', () => {
      selectedPurchaseMode = 'reserve_later';

      purchaseChoiceModal.classList.add('hidden');
      reservationFormModal.classList.remove('hidden');
    });

    // Volver al selector
    $('#cancel-purchase-choice').addEventListener('click', () => {
      purchaseChoiceModal.classList.add('hidden');
      numberModal.classList.remove('hidden');
    });

    // FORMULARIO DE PAGO INDEPENDIENTE
    // Reutilizamos los controles de pago que ya existen en el HTML,
    // pero los trasladamos a un modal separado del formulario de reserva.
    const paymentMethod = $('#payment-method');
    const digitalPaymentFields = $('#digital-payment-fields');
    const cashPaymentNotice = $('#cash-payment-notice');
    const organizerPaymentInfo = $('#organizer-payment-info');
    const operationInput = $('input[name="operation_number"]');
    const proofInput = $('#payment-proof');

    console.log('Comprobante:', proofInput);
    console.log('Required:', proofInput?.required);
    console.log('Validación:', proofInput?.validationMessage);

    const paymentModal = document.createElement('section');
    paymentModal.id = 'payment-form-modal';
    paymentModal.className = 'modal hidden';
    paymentModal.innerHTML = `
      <div class="modal-content">
        <h2>Completar pago</h2>
        <p id="payment-reservation-summary" class="muted"></p>
        <form id="payment-form">
          <div id="payment-method-container"></div>
          <div id="payment-details-container"></div>
          <div class="form-actions">
            <button type="submit" class="primary-button">Enviar pago</button>
            <button type="button" id="cancel-payment-form" class="secondary-button">Cancelar</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(paymentModal);

    const paymentForm = $('#payment-form');
    const paymentMethodContainer = $('#payment-method-container');
    const paymentDetailsContainer = $('#payment-details-container');

    // MOVER COMPLETAMENTE LOS CAMPOS DE PAGO AL MODAL INDEPENDIENTE
    const paymentMethodLabel = paymentMethod.closest('label');

    // Identificar el título y separador originales
    const paymentHeading = paymentMethodLabel?.previousElementSibling;
    const divider = paymentHeading?.previousElementSibling;

    // Retirar el título y separador del formulario de reserva
    if (paymentHeading && paymentHeading.tagName === 'H3') {
      paymentHeading.remove();
    }

    if (divider && divider.tagName === 'HR') {
      divider.remove();
    }

    // Trasladar el selector al modal de pago
    if (paymentMethodLabel) {
      paymentMethodContainer.appendChild(paymentMethodLabel);
    }

    paymentDetailsContainer.appendChild(digitalPaymentFields);
    paymentDetailsContainer.appendChild(cashPaymentNotice);

    // RECUPERAR MEDIOS DE PAGO DESDE SUPABASE
    async function renderOrganizerPaymentInfo() {
      organizerPaymentInfo.innerHTML = '<p>Cargando datos de pago...</p>';

      if (!currentRaffle?.organizerId) {
      organizerPaymentInfo.innerHTML =
        '<p>No se encontró el organizador de esta rifa.</p>';
      return;
    }

    // BUSCAR LA CUENTA DEL ORGANIZADOR
    const { data: organizer, error: organizerError } = await supabase
      .schema('lotorichi')
      .from('organizers')
      .select('user_id')
      .eq('id', currentRaffle.organizerId)
      .maybeSingle();

    if (organizerError || !organizer?.user_id) {
      console.error('Error al consultar el organizador:', organizerError);
      organizerPaymentInfo.innerHTML =
        '<p>No se encontró la información del organizador.</p>';
      return;
    }

    // BUSCAR SUS MEDIOS DE PAGO
    const { data, error } = await supabase
      .schema('lotorichi')
      .from('organizer_payment_settings')
      .select('datos_pago')
      .eq('user_id', organizer.user_id)
      .maybeSingle();

    if (error) {
      console.error('Error al consultar los medios de pago:', error);
      organizerPaymentInfo.innerHTML =
        '<p>No se pudieron cargar los datos de pago.</p>';
      return;
    }

      const settings = data?.datos_pago || {};
      const method = paymentMethod.value;
      let html = '';

      if (method === 'Yape' || method === 'Plin') {
        const details = settings[method.toLowerCase()];

        if (!details) {
          organizerPaymentInfo.innerHTML =
            '<p>No hay datos registrados.</p>';
          return;
        }

        html = `
          <h3>Datos de ${method}</h3>
          <p><strong>Titular:</strong> ${details.holder || 'No registrado'}</p>
          <p><strong>Celular:</strong> ${details.phone || 'No registrado'}</p>
          ${details.qr ? `
            <p><strong>Escanea el código QR:</strong></p>
            <img src="${details.qr}" alt="QR de ${method}"
              style="width:160px;max-width:180px;height:auto;object-fit:contain;">
          ` : '<p>QR no disponible.</p>'}
        `;
      } else if (method === 'Transferencia bancaria') {
        const bank = settings.bank || {};

        html = `
          <h3>Datos bancarios</h3>
          <p><strong>Banco:</strong> ${bank.name || 'No registrado'}</p>
          <p><strong>Titular:</strong> ${bank.holder || 'No registrado'}</p>
          <p><strong>Tipo de cuenta:</strong> ${bank.accountType || 'No registrado'}</p>
          <p><strong>Número de cuenta:</strong> ${bank.account || 'No registrado'}</p>
          <p><strong>CCI:</strong> ${bank.cci || 'No registrado'}</p>
        `;
      }

      organizerPaymentInfo.innerHTML = html;
    }

    paymentMethod.addEventListener('change', () => {
      const isCash = paymentMethod.value === 'Efectivo';
      digitalPaymentFields.classList.toggle('hidden', isCash);
      cashPaymentNotice.classList.toggle('hidden', !isCash);
      if (operationInput) operationInput.required = false;
      if (proofInput) proofInput.required = false;
      renderOrganizerPaymentInfo();
    });

    // VOLVER AL SELECTOR DE NÚMEROS DESDE LA RESERVA.
    $('#cancel-reservation-form').addEventListener('click', () => {
      $('#reservation-form-modal').classList.add('hidden');
      numberModal.classList.remove('hidden');
    });

    let reservationSubmitting = false;


    // REGISTRAR RESERVA EN DEMO O EN SUPABASE
    $('#reservation-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!DEMO_MODE) return;
      
      if (!currentRaffle || selectedNumbers.length === 0) {
        alert('No hay números seleccionados.');
        return;
      }

      if (reservationSubmitting) return;

      const form = event.currentTarget;
      const formData = new FormData(form);
      const normalizeNumber = value =>
        String(value).replace(/^0+/, '') || '0';

      const submitButton = form.querySelector('[type="submit"]');

      reservationSubmitting = true;

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Registrando...';
      }

      try {
        const countryCode = $('#reservation-phone-country').value;
        const phoneNumber = String(formData.get('phone') || '').replace(/\D/g, '');

        const participant = {
          firstName: String(formData.get('first_name') || '').trim(),
          lastName: String(formData.get('last_name') || '').trim(),
          phone: `${countryCode.replace(/\D/g, '')}${phoneNumber}`
        };

        const now = Date.now();
        const reservationMinutes = Number(currentRaffle.reservationMinutes);

        const expirationTime = now + (
          Number.isFinite(reservationMinutes) && reservationMinutes > 0
            ? reservationMinutes * 60 * 1000
            : 30 * 60 * 1000
        );

        const reservationId = (window.crypto && crypto.randomUUID)
          ? crypto.randomUUID()
          : `res-${now}-${Math.random().toString(36).slice(2, 9)}`;

        // MODO DEMOSTRACIÓN
        if (DEMO_MODE) {
          let reservations = [];

          try {
            reservations = JSON.parse(
              localStorage.getItem('lotorichi_demo_reservations') || '[]'
            );
          } catch (error) {
            throw new Error('No se pudieron recuperar las reservas Demo.');
          }

          const occupiedNumbers = reservations
            .filter(reservation =>
              reservation.raffle === currentRaffle.title &&
              ['Pendiente', 'Confirmado'].includes(reservation.status)
            )
            .map(reservation => normalizeNumber(reservation.number));

          const unavailableNumbers = selectedNumbers.filter(number =>
            occupiedNumbers.includes(normalizeNumber(number))
          );

          if (unavailableNumbers.length > 0) {
            alert(
              `Estos números ya no están disponibles: ${unavailableNumbers.join(', ')}`
            );
            return;
          }

          const newReservations = selectedNumbers.map(number => ({
            reservationId,
            raffle: currentRaffle.title,
            number,
            price: Number(currentRaffle.price),
            date: new Date(now).toLocaleDateString('es-PE'),
            createdAt: now,
            expiresAt: expirationTime,
            reminderSent: false,
            status: 'Pendiente',
            participant,
            paymentMethod: '',
            operationNumber: '',
            paymentProof: '',
            proofSubmittedAt: null,
            paymentStatus: 'Sin pagar'
          }));

          localStorage.setItem(
            'lotorichi_demo_reservations',
            JSON.stringify([...reservations, ...newReservations])
          );

        } else {
          

          // MODO REAL: RESERVA EN LOTORICHI

          // Comprobar si existe una sesión
          const { data: { session } } = await supabase.auth.getSession();

          // Iniciar sesión anónima si no existe
          if (!session) {
            const { error: authError } =
              await supabase.auth.signInAnonymously();

            if (authError) {
              throw new Error(
                'No se pudo iniciar la sesión de participante: ' +
                authError.message
              );
            }
          }

          // Procesar la reserva en Supabase
          const { data: reservationResult, error: reservationError } =
            await supabase
              .schema('lotorichi')
              .rpc('reservar_numeros', {
                p_raffle_id: currentRaffle.id,
                p_first_name: participant.firstName,
                p_last_name: participant.lastName,
                p_phone: participant.phone,
                p_numbers: selectedNumbers.map(Number)
              });

          if (reservationError) {
            throw new Error(
              'Error al procesar la reserva: ' + reservationError.message
            );
          }

          if (!reservationResult || reservationResult.ok !== true) {
            throw new Error(
              reservationResult?.message || 'No se pudo confirmar la reserva.'
            );
          }

          console.log('Reserva confirmada por Supabase:', reservationResult);

    }
        alert(
          '¡Tu solicitud de reserva fue registrada! Ahora puedes completar el pago desde «Mis números».'
        );

        form.reset();
        $('#reservation-form-modal').classList.add('hidden');
        selectedNumbers = [];
        window.location.reload();

      } catch (error) {
        console.error('Error al registrar la reserva:', error);
        alert(error.message || 'No se pudo registrar la reserva.');

      } finally {
        reservationSubmitting = false;

        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = 'Enviar reserva';
        }
      }
    });

    // AGRUPAR LOS NÚMEROS DE UNA MISMA SOLICITUD.
    const getReservationGroupKey = item => {
      if (item.reservationId) return item.reservationId;
      // Compatibilidad con reservas anteriores, que no tenían reservationId.
      if (item.createdAt && item.participant) {
        return `legacy-${item.raffle}-${item.createdAt}-${item.participant.phone || ''}`;
      }
      return null;
    };

    let activePaymentGroupKey = null;

    function openPaymentModal(groupKey, groupItems) {
      if (!groupItems.length) return;
      if (groupItems.some(item =>
        item.status !== 'Pendiente' && item.status !== 'Rechazado'
    )) {
        alert('Esta reserva ya no está pendiente de pago.');
        return;
    }

      const expiration = groupItems[0].expiresAt;
      if (expiration && Date.now() >= expiration) {
        checkExpiredReservations();
        alert('El plazo de esta reserva venció. Ya no puedes completar el pago.');
        window.location.reload();
        return;
      }

      activePaymentGroupKey = groupKey;
      const total = groupItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
      $('#payment-reservation-summary').textContent =
        `${groupItems[0].raffle} · ${groupItems.length} número(s) · ${groupItems.map(item => item.number).join(', ')} · Total: S/ ${total.toFixed(2)}`;

      paymentForm.reset();
      paymentMethod.value = '';
      digitalPaymentFields.classList.add('hidden');
      cashPaymentNotice.classList.add('hidden');
      if (operationInput) operationInput.required = false;
      if (proofInput) proofInput.required = false;
      organizerPaymentInfo.innerHTML = '';
      paymentModal.classList.remove('hidden');
    }

    $('#cancel-payment-form').addEventListener('click', () => {
      paymentModal.classList.add('hidden');
      activePaymentGroupKey = null;
    });

    async function compressProofImage(file) {
      const image = await createImageBitmap(file);

      const maxWidth = 1400;
      const scale = Math.min(1, maxWidth / image.width);

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);

      const context = canvas.getContext('2d');

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);

      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();

      const compressedBlob = await new Promise(resolve => {
        canvas.toBlob(resolve, 'image/jpeg', 0.72);
      });

      if (!compressedBlob) {
        throw new Error('No se pudo comprimir el comprobante.');
      }

      return compressedBlob;
    }


    // ENVIAR EL PAGO EN MODO DEMOSTRACIÓN.
    // Este bloque NO consulta ni modifica Supabase.
    paymentForm.addEventListener('submit', async event => {
      event.preventDefault();

      if (!activePaymentGroupKey) return;

      const method = paymentMethod.value;

      if (!method) {
        alert('Selecciona un método de pago.');
        return;
      }

      const operationNumber = operationInput
        ? operationInput.value.trim()
        : '';

      const proofFile = proofInput?.files?.[0] || null;

      if (method !== 'Efectivo' && !operationNumber && !proofFile) {
        alert('Proporciona el número de operación o adjunta el comprobante.');
        return;
      }

      let proofData = '';

      if (proofFile) {
        if (!proofFile.type.startsWith('image/')) {
          alert('Adjunta un archivo de imagen como comprobante.');
          return;
        }

        try {
          const proofBlob = await compressProofImage(proofFile);

          proofData = await new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(
              new Error('No se pudo procesar el comprobante.')
            );

            reader.readAsDataURL(proofBlob);
          });

        } catch (error) {
          console.error('Error al procesar el comprobante:', error);
          alert('No se pudo procesar la imagen. Intenta nuevamente.');
          return;
        }
      }

      let reservations = [];

      try {
        reservations = JSON.parse(
          localStorage.getItem('lotorichi_demo_reservations') || '[]'
        );
      } catch (error) {
        console.error('Error al recuperar las reservas Demo:', error);
        alert('No se pudieron recuperar las reservas.');
        return;
      }

      const groupItems = reservations.filter(item =>
        getReservationGroupKey(item) === activePaymentGroupKey
      );

      if (!groupItems.length || groupItems.some(item =>
        item.status !== 'Pendiente' && item.status !== 'Rechazado'
      )) {
        alert('No se encontró una reserva disponible para completar el pago.');
        return;
      }

      const now = Date.now();

      reservations.forEach(item => {
        if (getReservationGroupKey(item) === activePaymentGroupKey) {
          item.status = 'Pendiente';
          item.paymentMethod = method;
          item.operationNumber = method === 'Efectivo'
            ? ''
            : operationNumber;
          item.paymentProof = method === 'Efectivo'
            ? ''
            : proofData;
          item.proofSubmittedAt = now;
          item.paymentStatus = method === 'Efectivo'
            ? 'Pendiente de verificación'
            : 'En revisión';
        }
      });

      try {
        localStorage.setItem(
          'lotorichi_demo_reservations',
          JSON.stringify(reservations)
        );
      } catch (error) {
        console.error('Error al guardar el pago Demo:', error);
        alert('No se pudo guardar el pago. Intenta con una imagen más pequeña.');
        return;
      }

      alert(method === 'Efectivo'
        ? 'Tu solicitud de pago en efectivo fue registrada y queda pendiente de verificación.'
        : 'Tu información de pago fue enviada correctamente y queda pendiente de revisión.');

      paymentModal.classList.add('hidden');
      activePaymentGroupKey = null;
      window.location.reload();
    });

    // CONTROLAR RESERVAS VENCIDAS
    async function checkExpiredReservations() {
      const reservations = JSON.parse(
        localStorage.getItem('lotorichi_demo_reservations') || '[]'
      );

      const now = Date.now();
      let changed = false;
      const updatedReservationIds = new Set();

      for (const reservation of reservations) {
        const proofWasOnTime =
          reservation.proofSubmittedAt &&
          reservation.expiresAt &&
          reservation.proofSubmittedAt <= reservation.expiresAt;

        const isExpired =
          reservation.expiresAt &&
          now >= reservation.expiresAt &&
          !proofWasOnTime;

        if (reservation.status === 'Pendiente' && isExpired) {
          reservation.status = 'Vencido';
          changed = true;
        }

        // Sincronizar también reservas que ya estaban vencidas
        if (
      !DEMO_MODE &&
      reservation.status === 'Vencido' &&
      isExpired &&
      reservation.reservationId &&
      !updatedReservationIds.has(reservation.reservationId)
    ) {

          updatedReservationIds.add(reservation.reservationId);

          const { error } = await supabase
            .schema('public')
            .from('participantes')
            .update({ estado: 'vencido' })
            .eq('reservation_id', reservation.reservationId);

          if (error) {
            console.error(
              'Error al actualizar reserva vencida en Supabase:',
              error
            );
          }
        }
      }

      if (changed) {
        localStorage.setItem(
          'lotorichi_demo_reservations',
          JSON.stringify(reservations)
        );
      }
    }

    // Revisar al cargar el panel
    checkExpiredReservations();

      $('#participant-name').textContent =
        identity || 'Participante';

      $('#participant-raffle-count').textContent = '1';

      // CONTAR PARTICIPACIONES ACTIVAS
    const activeParticipations = participations.filter(item =>
      ['Pendiente', 'Confirmado'].includes(item.status)
    );

    // NÚMEROS RESERVADOS
    $('#participant-number-count').textContent =
      activeParticipations.length;

    // PAGOS PENDIENTES
    $('#participant-pending-count').textContent =
      participations.filter(item => item.status === 'Pendiente').length;

    // PARTICIPACIONES CONFIRMADAS
    $('#participant-confirmed-count').textContent =
      participations.filter(item => item.status === 'Confirmado').length;

      const participantTable = $('#participant-table');
    const savedForTable = participations;
      const tableGroups = new Map();
      savedForTable.forEach(item => {
        const key = getReservationGroupKey(item);
        if (!key) return;
        if (!tableGroups.has(key)) tableGroups.set(key, []);
        tableGroups.get(key).push(item);
      });

      
    const renderedGroups = new Set();

    participantTable.innerHTML = participations.map(item => {
      const groupKey = getReservationGroupKey(item);
      const isSavedReservation = groupKey && tableGroups.has(groupKey);

      // Agrupar todos los números de una misma solicitud
      const groupItems = isSavedReservation
        ? tableGroups.get(groupKey)
        : [item];

      // Evitar mostrar varias filas para la misma solicitud
      if (isSavedReservation && renderedGroups.has(groupKey)) {
        return '';
      }

      if (isSavedReservation) {
        renderedGroups.add(groupKey);
      }

      const groupIndex = isSavedReservation
        ? Array.from(tableGroups.keys()).indexOf(groupKey)
        : -1;

      const numbers = groupItems
        .map(reservation => reservation.number)
        .join(' · ');

      const total = groupItems.reduce(
        (sum, reservation) => sum + Number(reservation.price || 0),
        0
      );

      const groupStatus = groupItems.some(
        reservation => reservation.status === 'Pendiente'
      )
        ? 'Pendiente'
        : groupItems[0].status;

      const groupExpired = groupItems.some(reservation =>
      reservation.expiresAt &&
      Date.now() >= new Date(reservation.expiresAt).getTime()
    );

    const showPaymentButton =
      isSavedReservation &&
      !groupExpired &&
      (
        groupStatus === 'Rechazado' ||
        (
          groupStatus === 'Pendiente' &&
          !groupItems.some(reservation =>
            reservation.paymentProof ||
            reservation.operationNumber ||
            reservation.paymentStatus === 'En revisión' ||
            reservation.paymentStatus === 'Pendiente de verificación'
          )
        )
      );

      const paymentButton = showPaymentButton
        ? `<button
            type="button"
            class="primary-button"
            data-complete-payment="${groupIndex}"
            style="width:auto; padding:8px 14px; font-size:12px; white-space:nowrap;">
            Completar pago
          </button>`
        : '';

      return `
        <tr>
          <td>${item.raffle}</td>
          <td>${numbers}</td>
          <td>S/ ${total.toFixed(2)}</td>
          <td>${item.date || ''}</td>
          <td>
            <span class="status-tag ${groupStatus === 'Confirmado' ? 'active' : 'draft'}">
              ${groupStatus}
            </span>
            ${paymentButton}
          </td>
        </tr>
      `;
    }).join('');

      // ABRIR EL FORMULARIO DE PAGO
    participantTable.addEventListener('click', event => {
      const button = event.target.closest('[data-complete-payment]');

      if (!button) return;

      const index = Number(button.dataset.completePayment);
      const groupKeys = Array.from(tableGroups.keys());
      const groupKey = groupKeys[index];

      console.log('Clic en Completar pago');
      console.log('Índice:', index);
      console.log('Reserva:', groupKey);

      if (!groupKey) {
        alert('No se pudo identificar la reserva seleccionada.');
        return;
      }

      const groupItems = tableGroups.get(groupKey) || [];

      openPaymentModal(groupKey, groupItems);
    });

      // ACTUALIZAR RESERVAS AUTOMÁTICAMENTE
    let lastReservationsSnapshot =
      localStorage.getItem('lotorichi_demo_reservations') || '[]';

    const refreshReservationsIfChanged = () => {
      const currentSnapshot =
        localStorage.getItem('lotorichi_demo_reservations') || '[]';

      if (currentSnapshot !== lastReservationsSnapshot) {
        lastReservationsSnapshot = currentSnapshot;
        window.location.reload();
      }
    };

    // Detectar cambios desde otra pestaña
    window.addEventListener('storage', event => {
      if (event.key === 'lotorichi_demo_reservations') {
        refreshReservationsIfChanged();
      }
    });

    // Detectar cuando volvemos a la pestaña
    window.addEventListener('focus', refreshReservationsIfChanged);
      return;
    }
    // ==========================================
    // VALIDAR SESIÓN DEL PARTICIPANTE
    // ==========================================

     const { data: { session }, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        let user = session?.user;

        if (!user) {
          const { data, error: anonymousError } =
            await supabase.auth.signInAnonymously();

          if (anonymousError) throw anonymousError;

          user = data.user;
        }

        if (!user) {
          throw new Error('No se pudo crear la sesión del participante.');
        }

    let participantDisplayName = 'Participante';

    // ACCESO ANÓNIMO
    if (user.is_anonymous) {
      participantDisplayName = 'Participante';

    // ACCESO CON CUENTA REGISTRADA
    } else {
      const { data: profile, error: profileError } =
        await supabase
          .from('profiles')
          .select('role, full_name')
          .eq('id', user.id)
          .maybeSingle();

      if (!profileError && profile?.role === 'participant') {
          participantDisplayName =
            profile.full_name || 'Mis participaciones';
        } else {
          participantDisplayName = 'Participante';
        }
      }

    $('#participant-name').textContent = participantDisplayName;

      // ==========================================
      // MIS NÚMEROS: CARGAR RESERVAS REALES
      // ==========================================

      async function loadMyReservations() {
        const table = $('#participant-table');

        table.innerHTML = `
          <tr><td colspan="5">Cargando tus reservas...</td></tr>
        `;

        // Buscar el registro del participante
        const { data: participant, error: participantError } = await supabase
          .schema('lotorichi')
          .from('participants')
          .select('id, first_name, last_name, phone')
          .eq('user_id', user.id)
          .maybeSingle();

        if (participantError) throw participantError;

        currentParticipantProfile = participant || null;

        if (participant) {
        $('#profile-first-name').value = participant.first_name || '';
        $('#profile-last-name').value = participant.last_name || '';

        const savedPhone = participant.phone || '';
        const countrySelect = $('#profile-phone-country');
        const phoneInput = $('#profile-phone');

        const countryOption = [...countrySelect.options]
            .find(option => savedPhone.startsWith(option.value));

        if (countryOption) {
            countrySelect.value = countryOption.value;
            phoneInput.value = savedPhone.slice(countryOption.value.length);
        } else {
            phoneInput.value = savedPhone;
        }
    }
        console.log('USUARIO ACTUAL:', user.id);
        console.log('PARTICIPANTE ENCONTRADO:', participant);
        console.log('ERROR PARTICIPANTE:', participantError);

        currentParticipantId = participant?.id || null;

        if (!participant) {
          const profileTitle = document.querySelector('#participant-profile h2');
          const profileDescription = document.querySelector('#participant-profile .muted');
          const saveProfileButton = document.getElementById('save-participant-profile');

          if (profileTitle) profileTitle.textContent = '¡Bienvenido a LOTORICHI!';
          if (profileDescription) profileDescription.textContent = 'Registra tus datos para comenzar a participar en nuestras rifas.';
          if (saveProfileButton) saveProfileButton.textContent = 'Continuar a las rifas';
          const participantProfile = document.getElementById('participant-profile');

          if (participantProfile) {
            participantProfile.classList.add('participant-profile-onboarding');
            participantProfile.classList.remove('hidden');
            participantProfile.scrollIntoView({
              behavior: 'smooth',
              block: 'start'
            });
          }

          table.innerHTML = `
            <tr><td colspan="5">Todavía no tienes participaciones.</td></tr>
          `;
          return;
        }

        // Buscar sus reservas
        const { data: reservations, error: reservationsError } = await supabase
          .schema('lotorichi')
          .from('reservations')
          .select('id, raffle_id, status, expires_at, total_amount, created_at')
          .eq('participant_id', participant.id)
          .order('created_at', { ascending: false });

        if (reservationsError) throw reservationsError;

        participantReservationsData = reservations || [];

        if (!reservations || reservations.length === 0) {
          table.innerHTML = `
            <tr><td colspan="5">Todavía no tienes reservas.</td></tr>
          `;

          $('#participant-raffle-count').textContent = '0';
          $('#participant-number-count').textContent = '0';
          $('#participant-pending-count').textContent = '0';
          $('#participant-confirmed-count').textContent = '0';
          return;
        }

        const reservationIds = reservations.map(item => item.id);
            // Consultar los pagos registrados para estas reservas
        const { data: paymentRows, error: paymentsError } = await supabase
          .schema('lotorichi')
          .from('payments')
          .select('id, reservation_id, status, created_at')
          .in('reservation_id', reservationIds)
          .order('created_at', { ascending: false });

        if (paymentsError) throw paymentsError;

        // Conservar el pago más reciente de cada reserva
        const paymentMap = new Map();

        (paymentRows || []).forEach(payment => {
          if (!paymentMap.has(payment.reservation_id)) {
            paymentMap.set(payment.reservation_id, payment);
          }
        });

        const raffleIds = [...new Set(reservations.map(item => item.raffle_id))];

        // Obtener los números asociados a las reservas
        const { data: reservationNumbers, error: numbersError } = await supabase
          .schema('lotorichi')
          .from('reservation_numbers')
          .select('reservation_id, unit_price, raffle_number_id')
          .in('reservation_id', reservationIds);

        if (numbersError) throw numbersError;

        const numberIds = (reservationNumbers || []).map(item => item.raffle_number_id);

        let raffleNumberRows = [];

        if (numberIds.length) {
          const { data, error } = await supabase
            .schema('lotorichi')
            .from('raffle_numbers')
            .select('id, number_value, status')
            .in('id', numberIds);

          if (error) throw error;
          raffleNumberRows = data || [];
        }

        // Obtener nombres de las rifas
        const { data: raffleRows, error: raffleError } = await supabase
          .schema('lotorichi')
          .from('raffles')
          .select('id, title')
          .in('id', raffleIds);

        if (raffleError) throw raffleError;

        const raffleMap = new Map((raffleRows || []).map(item => [item.id, item.title]));
        const numberMap = new Map(raffleNumberRows.map(item => [item.id, item.number_value]));
        
        // ==========================================
        // APLICAR CRITERIOS DE LOS FILTROS
        // ==========================================

        function getFilteredParticipantReservations() {
          const search = ($('#participant-search')?.value || '').trim().toLowerCase();
          const raffleIdFilter = $('#participant-filter-raffle')?.value || '';
          const statusFilter = $('#participant-filter-status')?.value || '';
          const dateFrom = $('#participant-filter-from')?.value || '';
          const dateTo = $('#participant-filter-to')?.value || '';

          return reservations.filter(reservation => {
            const raffleTitle = raffleMap.get(reservation.raffle_id) || 'Rifa';

            const numbers = (reservationNumbers || [])
              .filter(item => item.reservation_id === reservation.id)
              .map(item => numberMap.get(item.raffle_number_id))
              .filter(value => value !== undefined)
              .join(' ');

            const latestPayment = paymentMap.get(reservation.id);

            const paymentUnderReview = latestPayment?.status === 'pending';

            const expirationTime = reservation.expires_at
              ? new Date(reservation.expires_at).getTime()
              : null;

            const originalStatus = String(reservation.status || '').toLowerCase();

            const isExpired =
              originalStatus === 'pending' &&
              expirationTime !== null &&
              Date.now() >= expirationTime &&
              !paymentUnderReview;

            const status = isExpired ? 'expired' : originalStatus;

            const matchesSearch =
              !search ||
              raffleTitle.toLowerCase().includes(search) ||
              numbers.toLowerCase().includes(search);

            const matchesRaffle =
              !raffleIdFilter || reservation.raffle_id === raffleIdFilter;

            let matchesStatus = true;

            if (statusFilter === 'review') {
              matchesStatus = paymentUnderReview;
            } else if (statusFilter === 'pending') {
              matchesStatus = status === 'pending' && !paymentUnderReview;
            } else if (statusFilter) {
              matchesStatus = status === statusFilter;
            }

            const reservationDate = reservation.created_at
              ? new Date(reservation.created_at).toISOString().slice(0, 10)
              : '';

            const matchesFrom = !dateFrom || reservationDate >= dateFrom;
            const matchesTo = !dateTo || reservationDate <= dateTo;

            return (
              matchesSearch &&
              matchesRaffle &&
              matchesStatus &&
              matchesFrom &&
              matchesTo
            );
          });
        }
        // ==========================================
          // PREPARAR DATOS PARA LOS FILTROS
          // ==========================================

          const raffleFilter = $('#participant-filter-raffle');

          if (raffleFilter) {
            const selectedRaffle = raffleFilter.value;

            raffleFilter.innerHTML = '<option value="">Todas las rifas</option>';

            (raffleRows || []).forEach(raffle => {
              const option = document.createElement('option');
              option.value = raffle.id;
              option.textContent = raffle.title;
              raffleFilter.appendChild(option);
            });

            raffleFilter.value = selectedRaffle;
          }

        // Mostrar cada reserva agrupando sus números
            let totalNumbers = 0;
            let pendingCount = 0;
            let confirmedCount = 0;

            table.innerHTML = reservations.map(reservation => {
          const numbers = (reservationNumbers || []).filter(
            item => item.reservation_id === reservation.id
          );

          totalNumbers += numbers.length;

        const originalStatus = String(reservation.status || '').toLowerCase();
    const latestPayment = paymentMap.get(reservation.id);

    const paymentUnderReview =
      latestPayment?.status === 'pending';

    const expirationTime = reservation.expires_at
      ? new Date(reservation.expires_at).getTime()
      : null;

    const isExpired =
      originalStatus === 'pending' &&
      expirationTime !== null &&
      Date.now() >= expirationTime &&
      !paymentUnderReview;

    const status = isExpired ? 'expired' : originalStatus;

    if (status === 'pending') pendingCount++;
    if (status === 'confirmed' || status === 'paid') confirmedCount++;
    
    const raffleTitle = raffleMap.get(reservation.raffle_id) || 'Rifa';

    const numberList = numbers
      .map(item => numberMap.get(item.raffle_number_id))
      .filter(value => value !== undefined)
      .join(', ');

    const total = Number(reservation.total_amount || 0);

    const statusLabel = {
      pending: 'Pendiente de pago',
      confirmed: 'Confirmada',
      paid: 'Pagada',
      expired: 'Vencida',
      cancelled: 'Cancelada'
    }[status] || reservation.status;

    const displayStatusLabel = paymentUnderReview
      ? 'Pago enviado · En revisión'
      : statusLabel;

    const canPay =
      status === 'pending' &&
      !paymentUnderReview &&
      expirationTime !== null &&
      expirationTime > Date.now();

          const paymentButton = canPay
            ? `
              <button
                type="button"
                class="primary-button"
                data-real-payment="${reservation.id}"
                style="margin-top:8px;">
                Completar pago
              </button>
            `
            : '';

          const date = new Date(reservation.created_at)
            .toLocaleDateString('es-PE');

          return `
              <tr
                data-raffle-id="${reservation.raffle_id}"
                data-status="${paymentUnderReview ? 'review' : status}"
                data-search="${`${raffleTitle} ${numberList}`.toLowerCase()}"
                data-date="${reservation.created_at ? new Date(reservation.created_at).toISOString().slice(0, 10) : ''}"
              >
                <td>${raffleTitle}</td>
                <td>${numberList || '—'}</td>
                <td>S/ ${total.toFixed(2)}</td>
                <td>${date}</td>
                <td>
                  <span class="status-tag ${status === 'confirmed' || status === 'paid' ? 'active' : 'draft'}">
                    ${displayStatusLabel}
                  </span>
                  ${paymentButton}
                </td>
              </tr>
            `;
          }).join('');

        // ==========================================
        // APLICAR FILTROS EN MIS NÚMEROS
        // ==========================================

        function applyParticipantFilters() {
          const search = ($('#participant-search')?.value || '').trim().toLowerCase();
          const raffle = $('#participant-filter-raffle')?.value || '';
          const status = $('#participant-filter-status')?.value || '';
          const from = $('#participant-filter-from')?.value || '';
          const to = $('#participant-filter-to')?.value || '';

          table.querySelectorAll('tbody tr').forEach(row => {
            const matchesSearch =
              !search || row.dataset.search.includes(search);

            const matchesRaffle =
              !raffle || row.dataset.raffleId === raffle;

            const matchesStatus =
              !status || row.dataset.status === status;

            const matchesFrom =
              !from || row.dataset.date >= from;

            const matchesTo =
              !to || row.dataset.date <= to;

            row.hidden = !(
              matchesSearch &&
              matchesRaffle &&
              matchesStatus &&
              matchesFrom &&
              matchesTo
            );
          });
        }

        $('#participant-search').oninput = applyParticipantFilters;
        $('#participant-filter-raffle').onchange = applyParticipantFilters;
        $('#participant-filter-status').onchange = applyParticipantFilters;
        $('#participant-filter-from').onchange = applyParticipantFilters;
        $('#participant-filter-to').onchange = applyParticipantFilters;

        $('#participant-clear-filters').onclick = () => {
          $('#participant-search').value = '';
          $('#participant-filter-raffle').value = '';
          $('#participant-filter-status').value = '';
          $('#participant-filter-from').value = '';
          $('#participant-filter-to').value = '';

          applyParticipantFilters();
        };

        applyParticipantFilters();
            table.querySelectorAll('[data-real-payment]').forEach(button => {
          button.addEventListener('click', () => {
            const reservation = reservations.find(
              item => item.id === button.dataset.realPayment
            );

            if (reservation) {
              openRealPaymentModal(reservation);
            }
          });
        });

        $('#participant-raffle-count').textContent = raffleIds.length;
        $('#participant-number-count').textContent = totalNumbers;
        $('#participant-pending-count').textContent = pendingCount;
        $('#participant-confirmed-count').textContent = confirmedCount;
      }

      // ==========================================
      // PAGOS REALES: MODAL Y MÉTODOS DE PAGO
      // ==========================================

      let activeRealReservation = null;
      let realPaymentMethods = [];
      let activeOrganizerPaymentDetails = {};

      const realPaymentModal = document.createElement('section');
      realPaymentModal.id = 'real-payment-modal';
      realPaymentModal.className = 'modal hidden';

      realPaymentModal.innerHTML = `
        <div class="modal-content">
          <h2>Completar pago</h2>
          <p id="real-payment-summary" class="muted"></p>

          <form id="real-payment-form">
            <label for="real-payment-method">Método de pago</label>
            <select id="real-payment-method" required>
              <option value="">Selecciona un método</option>
            </select>

            <div id="real-payment-details"></div>

            <label for="real-operation-reference">
              Número de operación
            </label>
            <input
              id="real-operation-reference"
              type="text"
              placeholder="Número de operación (opcional)"
            >

            <label for="real-payment-proof">
              Comprobante de pago
            </label>
            <input
              id="real-payment-proof"
              type="file"
              accept="image/*"
            >

            <div class="form-actions">
              <button type="submit" class="primary-button">
                Enviar pago
              </button>
              <button
                type="button"
                id="real-payment-cancel"
                class="secondary-button">
                Cancelar
              </button>
            </div>
          </form>
        </div>
      `;

      document.body.appendChild(realPaymentModal);

      const realPaymentForm = $('#real-payment-form');
      const realPaymentMethod = $('#real-payment-method');
      const realPaymentDetails = $('#real-payment-details');

      $('#real-payment-cancel').addEventListener('click', () => {
        realPaymentModal.classList.add('hidden');
        activeRealReservation = null;
      });
      

    function showRealPaymentDetails() {
      const selectedMethod = realPaymentMethods.find(
        method => method.id === realPaymentMethod.value
      );

      realPaymentDetails.innerHTML = '';

      if (!selectedMethod) return;

      const methodName = String(selectedMethod.method || '').toLowerCase();
      const details = activeOrganizerPaymentDetails;

      let paymentInfo = null;

      if (methodName.includes('yape')) {
        paymentInfo = details.yape;
      } else if (methodName.includes('plin')) {
        paymentInfo = details.plin;
      } else if (
        methodName.includes('bank') ||
        methodName.includes('transfer') ||
        methodName.includes('banco')
      ) {
        paymentInfo = details.bank;
      } else if (methodName.includes('cash') || methodName.includes('efectivo')) {
        paymentInfo = details.cash;
      }

      const addLine = (label, value) => {
        if (!value) return;

        const paragraph = document.createElement('p');
        paragraph.textContent = `${label}: ${value}`;
        realPaymentDetails.appendChild(paragraph);
      };

      if (paymentInfo) {
        addLine('Titular', paymentInfo.holder);
        addLine('Número', paymentInfo.phone);
        addLine('Banco', paymentInfo.name);
        addLine('Tipo de cuenta', paymentInfo.accountType);
        addLine('Cuenta', paymentInfo.account);
        addLine('CCI', paymentInfo.cci);
        addLine('Instrucciones', paymentInfo.instructions);

        if (paymentInfo.qr) {
          const image = document.createElement('img');
          image.src = paymentInfo.qr;
          image.alt = `Código QR de ${selectedMethod.display_name || selectedMethod.method}`;
          image.style.cssText = 'display:block;max-width:220px;width:100%;height:auto;margin:16px auto;border-radius:12px;';
          realPaymentDetails.appendChild(image);
        }
      }

      if (!paymentInfo && selectedMethod.destination_details) {
        const paragraph = document.createElement('p');
        paragraph.textContent = selectedMethod.destination_details;
        realPaymentDetails.appendChild(paragraph);
      }

      if (!realPaymentDetails.children.length) {
        realPaymentDetails.textContent =
          'Consulta los datos de pago con el organizador.';
      }
    }

    realPaymentMethod.addEventListener('change', showRealPaymentDetails);

      
    async function openRealPaymentModal(reservation) {
      activeRealReservation = reservation;
      activeOrganizerPaymentDetails = {};

      // Identificar al organizador de la rifa
      const { data: raffle, error: raffleError } = await supabase
        .schema('lotorichi')
        .from('raffles')
        .select('organizer_id')
        .eq('id', reservation.raffle_id)
        .maybeSingle();

        console.log('RESERVA - ID DE RIFA:', reservation.raffle_id);
        console.log('RIFA RECUPERADA:', raffle);
        console.log('ERROR CONSULTA RIFA:', raffleError);
        
      if (raffleError || !raffle?.organizer_id) {
        console.error('Error al identificar al organizador:', raffleError);
        alert('No se pudo identificar al organizador de esta rifa.');
        return;
      }

      // RECUPERAR DATOS DE PAGO MEDIANTE FUNCION SEGURA DE SUPABASE
      const { data: paymentSettings, error: settingsError } = await supabase
        .schema('lotorichi')
        .rpc('get_raffle_payment_settings', {
          p_raffle_id: reservation.raffle_id
        });

      if (settingsError) {
        console.error('Error al recuperar los datos de pago:', settingsError);
        alert('No se pudieron recuperar los datos de pago del organizador.');
        return;
      }

      console.log('DATOS DE PAGO RECUPERADOS:', paymentSettings);

      activeOrganizerPaymentDetails = paymentSettings || {};

      $('#real-payment-summary').textContent =
        `Total a pagar: S/ ${Number(reservation.total_amount).toFixed(2)}`;

      realPaymentMethod.innerHTML =
        '<option value="">Cargando métodos...</option>';

      realPaymentDetails.innerHTML = '';

      const { data, error } = await supabase
        .schema('lotorichi')
        .from('raffle_payment_methods')
        .select('id, method, display_name, destination_details')
        .eq('raffle_id', reservation.raffle_id)
        .eq('is_enabled', true);

      if (error) {
        console.error('Error al cargar métodos de pago:', error);
        alert('No se pudieron cargar los métodos de pago.');
        return;
      }

      realPaymentMethods = data || [];

      realPaymentMethod.innerHTML = `
        <option value="">Selecciona un método</option>
        ${realPaymentMethods.map(method => `
          <option value="${method.id}">
            ${method.display_name || method.method}
          </option>
        `).join('')}
      `;

      if (!realPaymentMethods.length) {
        alert('Esta rifa todavía no tiene métodos de pago habilitados.');
        return;
      }

      realPaymentForm.reset();
      realPaymentDetails.innerHTML = '';
      realPaymentModal.classList.remove('hidden');
    }


      // ==========================================
      // ENVIAR PAGO REAL A SUPABASE
      // ==========================================

      let realPaymentSubmitting = false;

      realPaymentForm.addEventListener('submit', async event => {
        event.preventDefault();

        if (realPaymentSubmitting || !activeRealReservation) return;

        const reservation = activeRealReservation;
        const methodId = realPaymentMethod.value;
        const operationReference = $('#real-operation-reference').value.trim();
        const proofFile = $('#real-payment-proof').files[0];

        if (!methodId) {
          alert('Selecciona un método de pago.');
          return;
        }

        if (!operationReference && !proofFile) {
          alert('Ingresa el número de operación o adjunta el comprobante.');
          return;
        }

        if (proofFile && !proofFile.type.startsWith('image/')) {
          alert('El comprobante debe ser una imagen.');
          return;
        }

        if (proofFile && proofFile.size > 2 * 1024 * 1024) {
          alert('La imagen no debe superar los 2 MB.');
          return;
        }

        if (
          reservation.status !== 'pending' ||
          new Date(reservation.expires_at).getTime() <= Date.now()
        ) {
          alert('Esta reserva ya no está vigente.');
          realPaymentModal.classList.add('hidden');
          return;
        }

        const submitButton = realPaymentForm.querySelector(
          '[type="submit"]'
        );

        realPaymentSubmitting = true;

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = 'Enviando pago...';
        }

        let uploadedFilePath = null;

        try {
                // EVITAR REGISTRAR PAGOS PENDIENTES DUPLICADOS.
          const { data: existingPayments, error: existingPaymentsError } =
            await supabase
              .schema('lotorichi')
              .from('payments')
              .select('id')
              .eq('reservation_id', reservation.id)
              .eq('status', 'pending')
              .limit(1);

          if (existingPaymentsError) throw existingPaymentsError;

          if (existingPayments && existingPayments.length > 0) {
            alert('Ya existe un pago enviado para esta reserva. Está pendiente de revisión.');
            realPaymentModal.classList.add('hidden');
            window.location.reload();
            return;
          }
          // Subir comprobante, si se adjuntó.
          if (proofFile) {
            const extension = proofFile.type === 'image/png'
              ? 'png'
              : proofFile.type === 'image/webp'
                ? 'webp'
                : 'jpg';

            uploadedFilePath =
              `${user.id}/${reservation.id}/${crypto.randomUUID()}.${extension}`;

            const { error: uploadError } = await supabase.storage
              .from('comprobantes-pago')
              .upload(uploadedFilePath, proofFile, {
                contentType: proofFile.type,
                upsert: false
              });

            if (uploadError) throw uploadError;
          }

          // Registrar el pago en LOTORICHI.
          const { error: paymentError } = await supabase
            .schema('lotorichi')
            .from('payments')
            .insert({
              reservation_id: reservation.id,
              payment_method_id: methodId,
              status: 'pending',
              amount: Number(reservation.total_amount),
              operation_reference: operationReference || null,
              receipt_url: uploadedFilePath
            });

          if (paymentError) throw paymentError;

          alert('¡Pago enviado correctamente! Está pendiente de revisión.');

          realPaymentModal.classList.add('hidden');
          activeRealReservation = null;

          window.location.reload();

        } catch (error) {
          console.error('Error al registrar el pago:', error);

          // Si falló el registro, retirar el archivo que se alcanzó a subir.
          if (uploadedFilePath) {
            const { error: removeError } = await supabase.storage
              .from('comprobantes-pago')
              .remove([uploadedFilePath]);

            if (removeError) {
              console.error('No se pudo retirar el comprobante:', removeError);
            }
          }

          alert(
            error.message ||
            'No se pudo registrar el pago. Intenta nuevamente.'
          );

        } finally {
          realPaymentSubmitting = false;

          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Enviar pago';
          }
        }
      });

      await loadMyReservations();

// ==========================================
// SINCRONIZACIÓN EN TIEMPO REAL - PARTICIPANTE
// ==========================================

let participantRefreshTimer = null;

function refreshParticipantReservations() {
  clearTimeout(participantRefreshTimer);

  participantRefreshTimer = setTimeout(() => {
    loadMyReservations().catch(error => {
      console.error('Error al actualizar Mis números:', error);
    });
  }, 500);
}

console.log('VERIFICAR REALTIME:', {
  DEMO_MODE,
  currentParticipantId,
  channelExistente: !!window.lotorichiParticipantChannel
});

if (
  !DEMO_MODE &&
  currentParticipantId &&
  !window.lotorichiParticipantChannel
) {
  window.lotorichiParticipantChannel = supabase
    .channel('participant-realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'reservations',
        filter: `participant_id=eq.${currentParticipantId}`
      },
      refreshParticipantReservations
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'payments'
      },
      refreshParticipantReservations
    )
    .subscribe(status => {

      console.log('ENTRANDO AL BLOQUE REALTIME', currentParticipantId);

      console.log('Realtime participante:', status);
    });
}

      // ==========================================
      // MODO REAL: CARGAR RIFAS DESDE LOTORICHI
      // ==========================================

      const availableRaffles = $('#available-raffles-list');

      availableRaffles.innerHTML = '<p>Cargando rifas disponibles...</p>';

      const raffleId = new URLSearchParams(window.location.search).get('rifa');

      const organizerIdFromUrl = new URLSearchParams(window.location.search).get('organizador');

      const backToRafflesButton = $('#back-to-raffles');

        if (backToRafflesButton && raffleId) {
          backToRafflesButton.classList.remove('hidden');
        }

  let raffleQuery = supabase
  .schema('lotorichi')
  .from('raffles')
  .select(`
    id,
    organizer_id,
    title,
    description,
    main_image_url,
    prize_description,
    currency,
    number_quantity,
    ticket_price,
    reservation_minutes,
    draw_at,
    status
  `)
  .eq('status', 'published');

if (raffleId) {
  const { data: sharedRaffle, error: sharedRaffleError } = await supabase
    .schema('lotorichi')
    .from('raffles')
    .select('organizer_id')
    .eq('id', raffleId)
    .maybeSingle();

  if (sharedRaffleError || !sharedRaffle) {
    console.error('Error al identificar al organizador:', sharedRaffleError);
    availableRaffles.innerHTML = '<p>No se pudo identificar al organizador.</p>';
    return;
  }

  if (backToRafflesButton) {
    backToRafflesButton.href =
      `./participante.html?organizador=${encodeURIComponent(sharedRaffle.organizer_id)}`;
  }

  raffleQuery = raffleQuery.eq('id', raffleId);

} else if (organizerIdFromUrl) {
  raffleQuery = raffleQuery.eq('organizer_id', organizerIdFromUrl);
}

const { data: raffles, error: rafflesError } =
  await raffleQuery.order('created_at', { ascending: false });


      if (rafflesError) {
        console.error('Error al cargar las rifas:', rafflesError);
        availableRaffles.innerHTML =
          '<p>No se pudieron cargar las rifas. Intenta nuevamente.</p>';
        return;
      }

      if (!raffles || raffles.length === 0) {
        availableRaffles.innerHTML =
          '<p class="muted">Todavía no hay rifas publicadas.</p>';
      } else {
        availableRaffles.innerHTML = raffles.map((raffle, index) => {
          const title = String(raffle.title || 'Rifa')
            .replace(/[&<>"']/g, char => ({
              '&': '&amp;',
              '<': '&lt;',
              '>': '&gt;',
              '"': '&quot;',
              "'": '&#39;'
            })[char]);

          const image = raffle.main_image_url
            ? `<img src="${raffle.main_image_url}" alt="${title}">`
            : '<div class="raffle-image-placeholder">Imagen del premio</div>';

          const drawDate = raffle.draw_at
            ? new Date(raffle.draw_at).toLocaleDateString('es-PE')
            : 'Por confirmar';

          return `
            <article class="metric-card raffle-public-card">
              <div class="raffle-card-layout">
                <div class="raffle-card-image">
                  ${image}
                </div>

                <div class="raffle-card-content">
                  <span class="status-tag active">Publicada</span>
                  <h3>${title}</h3>

                  <div class="raffle-prize">
                    <span>PREMIO PRINCIPAL</span>
                    <h2>${raffle.prize_description || 'Premio por anunciar'}</h2>
                  </div>

                  <div class="raffle-info-row">
                    <p>${raffle.currency || 'PEN'} ${Number(raffle.ticket_price).toFixed(2)} por número</p>
                    <p>Sorteo: ${drawDate}</p>
                  </div>

                  <button
                    type="button"
                    class="primary-button"
                    data-real-raffle="${index}">
                    ${raffleId ? 'Ver números' : 'VER ESTA RIFA'}
                  </button>
                </div>
              </div>
            </article>
          `;
        }).join('');

        console.log('Rifas publicadas cargadas:', raffles);
      }

      // ==========================================
      // MODO REAL: SELECTOR DE NÚMEROS
      // ==========================================

      let currentRaffle = null;
      let selectedNumbers = [];
      let raffleNumbers = [];
      let currentPage = 0;
      const pageSize = 100;

      let promotionsEnabled = false;
      let rafflePromotions = [];

      const numberModal = $('#number-selector-modal');
      const numberGrid = $('#number-grid');
      const selectedCount = $('#selected-number-count');
      const selectedTotal = $('#selected-number-total');

      const renderRealNumberPage = () => {
        const start = currentPage * pageSize;
        const pageNumbers = raffleNumbers.slice(start, start + pageSize);

        numberGrid.innerHTML = pageNumbers.map(item => {
          const number = String(item.number_value);
          const status = String(item.status || '').toLowerCase();

              const purchasedStatuses = [
          'sold', 'purchased', 'paid',
          'confirmed', 'pagado', 'vendido'
        ];

        const reservedStatuses = [
          'reserved', 'pending', 'pending_payment'
        ];

        const purchased = purchasedStatuses.includes(status);
        const reserved = reservedStatuses.includes(status);
        const occupied = purchased || reserved;

        const selected = selectedNumbers.includes(number);

        return `
          <button
            type="button"
            class="number-option ${reserved ? 'reserved' : ''} ${purchased ? 'purchased' : ''} ${selected ? 'selected' : ''}"
            data-number="${number}"
            ${occupied ? 'disabled' : ''}>
            ${number}
          </button>
          `;
        }).join('');

        $('#page-indicator').textContent =
          `Página ${currentPage + 1} de ${Math.max(1, Math.ceil(raffleNumbers.length / pageSize))}`;

        $('#previous-page').disabled = currentPage === 0;
        $('#next-page').disabled =
          (currentPage + 1) * pageSize >= raffleNumbers.length;
      };

      // ABRIR SELECTOR AL ELEGIR UNA RIFA
      availableRaffles.querySelectorAll('[data-real-raffle]').forEach(button => {
        button.addEventListener('click', async () => {
          const index = Number(button.dataset.realRaffle);
          currentRaffle = raffles[index];
          // Si estamos en el catálogo, abrir la página individual de la rifa
          if (!raffleId) {
            window.location.href =
              `./participante.html?rifa=${encodeURIComponent(currentRaffle.id)}&organizador=${encodeURIComponent(currentRaffle.organizer_id)}`;
            return;
          }
          selectedNumbers = [];
          currentPage = 0;
    
          const oldPromotionHint = $('#promotion-hint');
          if (oldPromotionHint) {
            oldPromotionHint.innerHTML = '';
          }

    promotionsEnabled = false;
    rafflePromotions = [];

    try {
      const { data: settings, error: settingsError } = await supabase
        .schema('lotorichi')
        .from('raffle_promotion_settings')
        .select('promotions_enabled')
        .eq('raffle_id', currentRaffle.id)
        .maybeSingle();

      if (settingsError) throw settingsError;

      promotionsEnabled = settings?.promotions_enabled === true;
      console.log('DIAGNÓSTICO CONFIGURACIÓN PROMOCIONES:', {
      raffleId: currentRaffle.id,
      settings,
      settingsError,
      promotionsEnabled
    });

      if (promotionsEnabled) {
        const { data: promotions, error: promotionsError } = await supabase
          .schema('lotorichi')
          .from('raffle_promotions')
          .select('quantity, promotional_price, is_active')
          .eq('raffle_id', currentRaffle.id)
          .eq('is_active', true)
          .order('quantity', { ascending: true });

        if (promotionsError) throw promotionsError;

            rafflePromotions = promotions || [];
            console.log('DIAGNÓSTICO LISTA PROMOCIONES:', {
          raffleId: currentRaffle.id,
          promotions,
          promotionsError
        });
      }
    } catch (error) {
      console.error('Error al cargar promociones:', error);
      promotionsEnabled = false;
      rafflePromotions = [];
      
    }

          $('#number-selector-title').textContent =
            `Números de ${currentRaffle.title}`;

          numberGrid.innerHTML = '<p>Cargando números...</p>';

          numberModal.classList.remove('hidden');

          const { data, error } = await supabase
            .schema('lotorichi')
            .from('raffle_numbers')
            .select('id, number_value, status')
            .eq('raffle_id', currentRaffle.id)
            .order('number_value', { ascending: true });

          if (error) {
            console.error('Error al cargar números:', error);
            numberGrid.innerHTML =
              '<p>No se pudieron cargar los números.</p>';
            return;
          }

          raffleNumbers = data || [];

          if (raffleNumbers.length === 0) {
            numberGrid.innerHTML =
              '<p>Esta rifa todavía no tiene números registrados.</p>';
            return;
          }

          renderRealNumberPage();

          selectedCount.textContent = '0';
          selectedTotal.textContent = 'S/ 0.00';
        });
      });

    // SELECCIONAR Y DESELECCIONAR NÚMEROS
  numberGrid.onclick = event => {
      const button = event.target.closest('[data-number]');

      if (!button || button.disabled) return;

      const number = button.dataset.number;

      if (selectedNumbers.includes(number)) {
          selectedNumbers = selectedNumbers.filter(n => n !== number);
      } else {
          selectedNumbers.push(number);
      }

      // ACTUALIZAR EL COLOR VISUAL DEL NÚMERO
      button.classList.toggle('selected', selectedNumbers.includes(number));

      const quantity = selectedNumbers.length;

      console.log('DIAGNÓSTICO DEL PRECIO:', {
      cantidadSeleccionada: quantity,
      rifaActual: currentRaffle,
      precio: currentRaffle?.price,
      precioTicket: currentRaffle?.ticket_price,
      promocionesActivas: promotionsEnabled,
      promociones: rafflePromotions
    });

    selectedCount.textContent = quantity;

    const total = calculatePromotionTotal(
      quantity,
      currentRaffle.ticket_price,
      promotionsEnabled,
      rafflePromotions
    );

    selectedTotal.textContent = `S/ ${total.toFixed(2)}`;

  // ESTILOS DE LA TARJETA PROMOCIONAL
  if (!document.getElementById('promotion-hint-styles')) {
    const style = document.createElement('style');
    style.id = 'promotion-hint-styles';

    style.textContent = `
      
  #promotion-hint {
    margin: 18px auto 16px;
    width: 100%;
    max-width: 470px;
    padding: 0 12px;
    box-sizing: border-box;
  }

  .promo-card {
    position: relative;
    overflow: hidden;
    width: 100%;
    box-sizing: border-box;
    padding: 24px 22px;
    border: 1px solid rgba(190, 150, 240, .55);
    border-radius: 22px;
    background: linear-gradient(145deg, #281044 0%, #492078 52%, #321456 100%);
    background-size: 200% 200%;
    color: #fff;
    text-align: center;
    box-shadow: 0 10px 30px rgba(49, 20, 86, .30);
    animation: promoAppear .4s ease-out, promoGlow 7s ease-in-out infinite;
  }

  .promo-card::before {
    content: '🎁';
    position: absolute;
    right: 18px;
    top: 12px;
    font-size: 28px;
    animation: promoGift 2.5s ease-in-out infinite;
  }

  .promo-card::after {
    content: '✦';
    position: absolute;
    left: 18px;
    top: 15px;
    color: #f5d68a;
    font-size: 25px;
    animation: promoSparkle 2s ease-in-out infinite;
  }

  .promo-card__eyebrow {
    margin: 0 0 12px;
    color: #f5d68a;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 1.5px;
    text-transform: uppercase;
  }

  .promo-card__title {
    margin: 0 0 12px;
    color: #fff;
    font-size: 26px;
    font-weight: 900;
    line-height: 1.2;
  }

  .promo-card__description {
    max-width: 360px;
    margin: 0 auto;
    color: #eee3fa;
    font-size: 16px;
    line-height: 1.5;
  }

  .promo-card__offer {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    width: 100%;
    box-sizing: border-box;
    margin-top: 12px;
    padding: 12px 4px;
    border-top: 1px solid rgba(255,255,255,.3);
    border-radius: 0;
    background: transparent;
  }

  .promo-card__offer-label {
    color: #fff;
    font-size: 23px;
    font-weight: 900;
    line-height: 1.2;
  }

  #promotion-hint .promo-card__offer-label .promo-card__quantity {
    color: #ffe08a !important;
    font-size: 46px !important;
    font-weight: 900 !important;
    line-height: 1 !important;
    display: inline-block;
    vertical-align: middle;
    margin-right: 5px;
  }

  .promo-card__price {
    color: #f5d68a;
    font-size: 30px;
    font-weight: 900;
    white-space: nowrap;
    animation: promoPricePulse 2s ease-in-out infinite;
  }

  .promo-card--achieved {
    border-color: rgba(245, 214, 138, .8);
    background: linear-gradient(145deg, #321456, #542782 55%, #39205f);
  }

  @keyframes promoAppear {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes promoGlow {
    0%, 100% {
      background-position: 0% 50%;
    }
    50% {
      background-position: 100% 50%;
    }
  }

  @keyframes promoGift {
    0%, 100% {
      transform: translateY(0) rotate(0);
    }
    50% {
      transform: translateY(-5px) rotate(7deg);
    }
  }

  @keyframes promoSparkle {
    0%, 100% {
      opacity: .45;
      transform: scale(.85) rotate(0);
    }
    50% {
      opacity: 1;
      transform: scale(1.15) rotate(20deg);
    }
  }

  @keyframes promoPricePulse {
    0%, 100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.035);
    }
  }

  .promo-trophy {
    display: inline-block;
    font-size: 30px;
    animation: promoTrophy 1.8s ease-in-out infinite;
  }

  @keyframes promoTrophy {
    0%, 100% {
      transform: translateY(0) rotate(-5deg);
    }
    50% {
      transform: translateY(-5px) rotate(5deg);
    }
  }

  @media (max-width: 480px) {
    #promotion-hint {
      padding: 0 8px;
    }

    .promo-card {
      padding: 22px 16px;
    }

    .promo-card__title {
      font-size: 23px;
    }

    .promo-card__description {
      font-size: 15px;
    }

  }

  @media (prefers-reduced-motion: reduce) {
    .promo-card,
    .promo-card::before,
    .promo-card::after,
    .promo-card__price {
      animation: none !important;
    }
  }
    `;

    document.head.appendChild(style);
  }

    let promotionHint = $('#promotion-hint');

    if (!promotionHint) {
      promotionHint = document.createElement('div');
      promotionHint.id = 'promotion-hint';
      selectedTotal.insertAdjacentElement('afterend', promotionHint);
    }

    const currentPromotion = promotionsEnabled
    ? rafflePromotions.find(item => Number(item.quantity) === quantity)
    : null;

  const nextPromotion = getNextPromotion(
    quantity,
    promotionsEnabled,
    rafflePromotions
  );

  if (quantity === 0 || !promotionsEnabled) {
    
  promotionHint.innerHTML = `
    <div class="promo-card promo-card--achieved">
      <div class="promo-success-banner">
        <span class="promo-trophy">🏆</span>
        <span>¡PROMOCIÓN DESBLOQUEADA!</span>
        <span class="promo-confetti">✨</span>
      </div>

      <p class="promo-card__title">
        ¡Lo conseguiste!
      </p>

      <p class="promo-card__description">
        Has alcanzado tu precio especial.
        ¡Ahora disfrutas de un beneficio exclusivo!
      </p>

      <div class="promo-card__offer">
        <span class="promo-card__offer-label">
          <strong class="promo-card__quantity">
            ${currentPromotion.quantity}
          </strong>
          NÚMEROS
        </span>

        <span class="promo-card__price">
          S/ ${Number(currentPromotion.promotional_price).toFixed(2)}
        </span>

        <span class="promo-benefit-caption">
          PRECIO PROMOCIONAL ACTIVADO
        </span>
      </div>

      <div class="promo-activated">
        <span class="promo-check">✓</span>
        ¡YA TIENES TU BENEFICIO!
      </div>

      ${hasNextPromotion ? `
        <p class="promo-next-level">
          ✨ ¡Puedes desbloquear una promoción todavía mayor!
        </p>
      ` : ''}
    </div>
  `;

  } else if (nextPromotion) {
    const missing = Number(nextPromotion.quantity) - quantity;

    promotionHint.innerHTML = `
      <div class="promo-card">
        <p class="promo-card__eyebrow">⚡ ¡APROVECHA LA OFERTA...!</p>
        <p class="promo-card__title">
          ¡Solo te falta ${missing} ${missing === 1 ? 'número' : 'números'}!
        </p>
        <p class="promo-card__description">
          COMPLETA LA SELECCION Y TENDRAS...
        </p>
        <div class="promo-card__offer">
          <span class="promo-card__offer-label">
            <strong class="promo-card__quantity">
              ${nextPromotion.quantity}
            </strong>
            Números
          </span>
          <span class="promo-card__price">
            S/ ${Number(nextPromotion.promotional_price).toFixed(2)}
          </span>
        </div>
      </div>
    `;
  } else {
    promotionHint.innerHTML = '';
  }

    renderRealNumberPage();

      };

      // PAGINACIÓN
      $('#previous-page').onclick = () => {
        if (currentPage > 0) {
          currentPage--;
          renderRealNumberPage();
        }
      };

      $('#next-page').onclick = () => {
        if ((currentPage + 1) * pageSize < raffleNumbers.length) {
          currentPage++;
          renderRealNumberPage();
        }
      };

      // CERRAR SELECTOR
      $('#close-number-selector').onclick = () => {
        numberModal.classList.add('hidden');
        selectedNumbers = [];
      };

      // CONFIRMAR SELECCIÓN Y MOSTRAR OPCIONES DE RESERVA
      let selectedPurchaseMode = null;

      $('#confirm-numbers-button').onclick = () => {
        if (!currentRaffle || selectedNumbers.length === 0) {
          alert('Selecciona al menos un número.');
          return;
        }

        numberModal.classList.add('hidden');
        $('#purchase-choice-modal').classList.remove('hidden');
      };


      // ELEGIR PAGAR AHORA
      $('#pay-now-button').onclick = () => {
        selectedPurchaseMode = 'pay_now';

        $('#purchase-choice-modal').classList.add('hidden');
        $('#reservation-form-modal').classList.remove('hidden');
        if (currentParticipantProfile) {
          $('#reservation-first-name').value =
            currentParticipantProfile.first_name || '';

          $('#reservation-last-name').value =
            currentParticipantProfile.last_name || '';

          const savedPhone = currentParticipantProfile.phone || '';
          const countrySelect = $('#reservation-phone-country');
          const phoneInput = $('#participant-phone');

          const countryOption = [...countrySelect.options]
            .find(option => savedPhone.startsWith(option.value));

          if (countryOption) {
            countrySelect.value = countryOption.value;
            phoneInput.value = savedPhone.slice(countryOption.value.length);
          } else {
            phoneInput.value = savedPhone;
          }
        }
      };


      // ELEGIR RESERVAR Y PAGAR DESPUÉS
      $('#reserve-later-button').onclick = () => {
        selectedPurchaseMode = 'pay_later';

        $('#purchase-choice-modal').classList.add('hidden');
        $('#reservation-form-modal').classList.remove('hidden');
        if (currentParticipantProfile) {
          $('#reservation-first-name').value =
            currentParticipantProfile.first_name || '';

          $('#reservation-last-name').value =
            currentParticipantProfile.last_name || '';

          const savedPhone = currentParticipantProfile.phone || '';
          const countrySelect = $('#reservation-phone-country');
          const phoneInput = $('#participant-phone');

          const countryOption = [...countrySelect.options]
            .find(option => savedPhone.startsWith(option.value));

          if (countryOption) {
            countrySelect.value = countryOption.value;
            phoneInput.value = savedPhone.slice(countryOption.value.length);
          } else {
            phoneInput.value = savedPhone;
          }
        }
      };


      // CANCELAR ELECCIÓN DE PAGO
      $('#cancel-purchase-choice').onclick = () => {
        $('#purchase-choice-modal').classList.add('hidden');
        numberModal.classList.remove('hidden');
        selectedPurchaseMode = null;
      };


      // CANCELAR FORMULARIO Y VOLVER A LAS OPCIONES
      $('#cancel-reservation-form').onclick = () => {
        $('#reservation-form-modal').classList.add('hidden');
        $('#purchase-choice-modal').classList.remove('hidden');
      };


      // GUARDAR PERFIL Y CREAR RESERVA EN SUPABASE
      let realReservationSubmitting = false;

      $('#reservation-form').addEventListener('submit', async event => {
        event.preventDefault();

        if (realReservationSubmitting) return;

        if (!currentRaffle || selectedNumbers.length === 0) {
          alert('Selecciona los números antes de continuar.');
          return;
        }

        if (!selectedPurchaseMode) {
          alert('Selecciona cómo deseas continuar.');
          return;
        }

        const form = event.currentTarget;
        const formData = new FormData(form);
        const button = form.querySelector('[type="submit"]');

        const firstName = String(formData.get('first_name') || '').trim();
        const lastName = String(formData.get('last_name') || '').trim();
        const countryCode = $('#reservation-phone-country').value;
        const phoneNumber = String(formData.get('phone') || '').replace(/\D/g, '');
        const phone = `${countryCode.replace(/\D/g, '')}${phoneNumber}`;

        if (!firstName || !lastName || !phoneNumber) {
          alert('Completa tus nombres, apellidos y teléfono.');
          return;
        }

        realReservationSubmitting = true;

        if (button) {
          button.disabled = true;
          button.textContent = 'Procesando reserva...';
        }

        const purchaseMode = selectedPurchaseMode;

        try {
          // 1. GUARDAR PERFIL DEL PARTICIPANTE
          const { data: profileData, error: profileError } = await supabase
            .schema('lotorichi')
            .rpc('guardar_perfil_participante', {
              p_first_name: firstName,
              p_last_name: lastName,
              p_phone: phone
            });

          if (profileError) throw profileError;

          if (!profileData || profileData.ok !== true) {
            throw new Error('No se pudo guardar tu perfil.');
          }

          console.log('PERFIL GUARDADO:', profileData);


          // 2. CREAR RESERVA DE NÚMEROS
          const { data: reservationResult, error: reservationError } = await supabase
            .schema('lotorichi')
            .rpc('reservar_numeros', {
              p_raffle_id: currentRaffle.id,
              p_first_name: firstName,
              p_last_name: lastName,
              p_phone: phone,
              p_numbers: selectedNumbers.map(Number)
            });

          if (reservationError) throw reservationError;

          if (!reservationResult || reservationResult.ok !== true) {
            throw new Error('No se pudo crear la reserva.');
          }

          console.log('RESERVA CREADA:', reservationResult);


          // 3. PREPARAR DATOS PARA EL MODAL DE PAGO
          const reservation = {
            id: reservationResult.reservation_id,
            raffle_id: currentRaffle.id,
            status: 'pending',
            expires_at: reservationResult.expires_at,
            total_amount: reservationResult.total_amount
          };


          // 4. CERRAR FORMULARIO Y LIMPIAR DATOS
          $('#reservation-form-modal').classList.add('hidden');
          form.reset();
          selectedNumbers = [];
          selectedPurchaseMode = null;


          // 5. ACTUALIZAR LA SECCIÓN MIS NÚMEROS
          try {
            await loadMyReservations();
          } catch (refreshError) {
            console.error('No se pudo actualizar Mis números:', refreshError);
          }


          // 6. CONTINUAR SEGÚN LA OPCIÓN ELEGIDA
          if (purchaseMode === 'pay_now') {
            try {
              await openRealPaymentModal(reservation);
            } catch (paymentError) {
              console.error('Error al abrir el modal de pago:', paymentError);
              alert(
                'Tu reserva fue creada, pero no se pudo abrir el pago. Puedes completarlo desde Mis números.'
              );
            }
          } else {
            alert('¡Tu reserva fue creada! Puedes consultar tus números en Mis números.');
          }

        } catch (error) {
          console.error('Error al procesar la reserva:', error);
          alert(error.message || 'No se pudo procesar tu reserva.');

        } finally {
          realReservationSubmitting = false;

          if (button) {
            button.disabled = false;
            button.textContent = 'Enviar reserva';
          }
        }
      });

    }

    // INICIAR PANEL DEL PARTICIPANTE
    loadParticipantPanel().catch(error => {
      console.error('Error al cargar el panel participante:', error);
    });
