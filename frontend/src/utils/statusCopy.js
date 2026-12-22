export function getFriendlyBookingMessage(status) {
  switch (status) {
    case 'pending':
      return 'Looking for an available verified driver.';
    case 'assigned':
      return 'A driver has been assigned and will confirm shortly.';
    case 'accepted':
      return 'Your driver has accepted the booking and is on the way.';
    case 'arrived':
      return 'Your driver has arrived at your pickup location.';
    case 'in_progress':
      return 'Your trip has started.';
    case 'completed':
      return 'Your trip has been completed.';
    case 'cancelled':
      return 'This booking was cancelled.';
    case 'rejected':
      return 'Reassigning a new driver for your booking.';
    default:
      return '';
  }
}

export function getFriendlyPaymentMessage(paymentStatus) {
  switch (paymentStatus) {
    case 'unpaid':
      return 'Waiting for customer confirmation.';
    case 'customer_confirmed':
      return 'Waiting for driver confirmation.';
    case 'driver_confirmed':
      return 'Waiting for customer confirmation.';
    case 'paid':
      return 'Payment verified.';
    case 'disputed':
      return 'Payment under review.';
    default:
      return '';
  }
}

export function getFriendlyVerificationLabel(status) {
  switch (status) {
    case 'not_submitted':
      return 'Not Submitted';
    case 'pending':
      return 'Pending Review';
    case 'approved':
      return 'Verified';
    case 'rejected':
      return 'Rejected';
    case 'resubmission_required':
      return 'Resubmission Required';
    default:
      return status || 'Pending';
  }
}
