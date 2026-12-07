export interface ValidationResult<T extends string> {
  isValid: boolean;
  errors: Partial<Record<T, string>>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm(values: {
  email: string;
  password: string;
}): ValidationResult<'email' | 'password'> {
  const errors: Partial<Record<'email' | 'password', string>> = {};

  if (!values.email.trim()) {
    errors.email = 'Email or username is required.';
  } else if (values.email.trim().length < 3) {
    errors.email = 'Must be at least 3 characters.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 9) {
    errors.password = 'Password must be at least 9 characters.';
  } else if (values.password.length > 50) {
    errors.password = 'Password must be 50 characters or less.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function getPasswordStrength(password: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!password) return { score: 0, label: '' };
  let score = 0;
  if (password.length >= 9) score++;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score++;
  if (password.length >= 12 && /[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['Too weak', 'Weak', 'Good', 'Strong'] as const;
  return { score: score as 0 | 1 | 2 | 3, label: labels[score] };
}

export function validateRegisterForm(values: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): ValidationResult<'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword'> {
  const errors: Partial<
    Record<'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword', string>
  > = {};

  if (!values.firstName.trim()) {
    errors.firstName = 'First name is required.';
  }

  if (!values.lastName.trim()) {
    errors.lastName = 'Last name is required.';
  }

  if (!values.email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  // Matches Nhost config: passwordMinLength = 9, maxLength = 50
  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 9) {
    errors.password = 'Password must be at least 9 characters (Nhost policy).';
  } else if (values.password.length > 50) {
    errors.password = 'Password must be 50 characters or less (Nhost policy).';
  } else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
    errors.password = 'Password must include at least one letter and one number.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please repeat your password.';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateProductForm(values: {
  title: string;
  brand: string;
  price: string;
  stock: string;
  description: string;
}): ValidationResult<'title' | 'brand' | 'price' | 'stock' | 'description'> {
  const errors: Partial<Record<'title' | 'brand' | 'price' | 'stock' | 'description', string>> = {};

  const trimmedTitle = values.title.trim();
  if (!trimmedTitle) {
    errors.title = 'Piece title is required.';
  } else if (trimmedTitle.length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  } else if (trimmedTitle.length > 80) {
    errors.title = 'Title must be 80 characters or less.';
  }

  if (!values.brand.trim()) {
    errors.brand = 'Atelier / Brand name is required.';
  }

  const parsedPrice = Number(values.price);
  if (!values.price.trim()) {
    errors.price = 'Price is required.';
  } else if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
    errors.price = 'Price must be a positive number.';
  } else if (parsedPrice > 10000) {
    errors.price = 'Price cannot exceed $10,000.';
  }

  const parsedStock = Number(values.stock);
  if (!values.stock.trim()) {
    errors.stock = 'Stock count is required.';
  } else if (!Number.isInteger(parsedStock) || parsedStock < 0) {
    errors.stock = 'Stock must be a whole number (0 or more).';
  }

  if (!values.description.trim() || values.description.trim().length < 10) {
    errors.description = 'Description must be at least 10 characters.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateStudioPublishForm(values: {
  title: string;
  price: string;
}): ValidationResult<'title' | 'price'> {
  const errors: Partial<Record<'title' | 'price', string>> = {};

  const trimmedTitle = values.title.trim();
  if (!trimmedTitle) {
    errors.title = 'Hoodie name is required.';
  } else if (trimmedTitle.length < 3) {
    errors.title = 'Hoodie name must be at least 3 characters.';
  } else if (trimmedTitle.length > 60) {
    errors.title = 'Hoodie name must be 60 characters or less.';
  } else if (!/[A-Za-z0-9\u0400-\u04FF]/.test(trimmedTitle)) {
    errors.title = 'Hoodie name must contain letters or numbers.';
  }

  const normalizedPrice = values.price.trim().replace(',', '.');
  const parsedPrice = Number(normalizedPrice);
  if (!normalizedPrice) {
    errors.price = 'Retail price is required.';
  } else if (!/^\d+(\.\d{1,2})?$/.test(normalizedPrice) || Number.isNaN(parsedPrice)) {
    errors.price = 'Enter a valid numeric price (e.g. 35 or 49.99).';
  } else if (parsedPrice <= 0) {
    errors.price = 'Price must be greater than 0 €.';
  } else if (parsedPrice < 15) {
    errors.price = 'Minimum retail price is 15 €.';
  } else if (parsedPrice > 500) {
    errors.price = 'Maximum retail price is 500 €.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}
