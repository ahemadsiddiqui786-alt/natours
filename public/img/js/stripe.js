/* eslint-disable */
import axios from 'axios';

export const bookTour = async tourId => {
    // 1) Get checkout session from API
    const session = await axios(`/api/v1/bookings/checkout-session/${tourId}`);

    // 2) Redirect the user to the Stripe-hosted Checkout page
    window.location.href = session.data.session.url;
};