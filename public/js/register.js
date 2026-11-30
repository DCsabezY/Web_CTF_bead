// Registration form: client-side validation with jQuery, then sending to the API.

// The API field names and the HTML elements belonging to them (selected by id).
// The error is always shown on these elements, whether the client or the server reports it.
const FIELDS = {
  name: "#team-name",
  bio: "#bio",
  color: "#team-color",
  birthDate: "#birth-date",
  level: "#level-group",
  categories: "#category-group",
  rulesAccepted: "#rules-group",
};

// ---------- Showing errors ----------

// Show an error at a field: a red border (CSS class) and a new error message element.
function showError(field, message) {
  const $element = $(FIELDS[field]);
  $element.addClass("invalid");

  // Create a new HTML element and insert it right after the field
  const $message = $("<div>").addClass("error-message").text(message);
  $element.after($message);
}

// Clear the error of one field (e.g. when the user corrects it).
function clearError(field) {
  const $element = $(FIELDS[field]);
  $element.removeClass("invalid");
  $element.next(".error-message").remove();
}

// Clear all errors, selected by class.
function clearAllErrors() {
  $(".invalid").removeClass("invalid");
  $(".error-message").remove();
  $("#general-error").addClass("d-none");
}

// ---------- Validation ----------

// Calculate the age from a date in "YYYY-MM-DD" format (same as on the server).
// For an empty or non-existent date it returns null.
function ageFromDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const [year, month, day] = text.split("-").map(Number);
  const birth = new Date(year, month - 1, day);
  if (birth.getMonth() !== month - 1 || birth.getDate() !== day) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  // If the birthday has not happened yet this year, the person is a year younger.
  const hadBirthday =
    today.getMonth() > month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() >= day);
  if (!hadBirthday) {
    age--;
  }
  return age;
}

// Collect the form data in the shape that the API expects.
function collectData() {
  return {
    name: $("#team-name").val().trim(),
    bio: $("#bio").val().trim(),
    color: $("#team-color").val(),
    birthDate: $("#birth-date").val(),
    // The value of the checked radio button; undefined if none is checked
    level: $("input[name='level']:checked").val(),
    // The values of all checked categories as an array
    categories: $("input[name='category']:checked")
      .map(function () {
        return $(this).val();
      })
      .get(),
    rulesAccepted: $("#rules").is(":checked"),
  };
}

// Client-side validation. The same rules as on the server.
// Returns { fieldName: "error message" }; if it is empty, there is no error.
function validate(data) {
  const errors = {};

  // Only Latin letters (accented ones too), so that look-alike Cyrillic letters
  // cannot be used to imitate an existing team.
  if (!/^[\p{Script=Latin}\d _-]{3,20}$/u.test(data.name)) {
    errors.name = "The team name must be 3–20 characters: Latin letters, digits, space, _ or -.";
  }

  if (data.bio.length < 10 || data.bio.length > 300) {
    errors.bio = "The introduction must be 10–300 characters long.";
  }

  if (!/^#[0-9a-f]{6}$/i.test(data.color)) {
    errors.color = "Choose a team color.";
  }

  const age = ageFromDate(data.birthDate);
  if (age === null) {
    errors.birthDate = "Enter a valid date.";
  } else if (age < 18) {
    errors.birthDate = "You must be at least 18 years old to take part.";
  } else if (age > 120) {
    errors.birthDate = "Please check the date of birth.";
  }

  if (!data.level) {
    errors.level = "Choose an experience level.";
  }

  if (data.categories.length === 0) {
    errors.categories = "Select at least one category.";
  }

  if (!data.rulesAccepted) {
    errors.rulesAccepted = "You must accept the rules to take part.";
  }

  return errors;
}

// ---------- Event handlers ----------

// $(function () { ... }): runs when the HTML of the page has been loaded.
$(function () {
  // Modifying an existing element: in the date picker, the latest selectable day
  // is today's date 18 years ago.
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 18);
  const twoDigits = (n) => String(n).padStart(2, "0");
  $("#birth-date").attr(
    "max",
    `${limit.getFullYear()}-${twoDigits(limit.getMonth() + 1)}-${twoDigits(limit.getDate())}`
  );

  // When the user changes a field, its error disappears.
  // We select all input and textarea elements by tag name.
  $("input, textarea").on("input change", function () {
    for (const field in FIELDS) {
      // closest(): the element itself or the nearest parent that matches
      if ($(this).closest(FIELDS[field]).length > 0) {
        clearError(field);
      }
    }
  });

  // The "Clear form" button also clears the errors.
  $("#register-form").on("reset", clearAllErrors);

  // Submission
  $("#register-form").on("submit", function (event) {
    event.preventDefault(); // do not reload the page

    clearAllErrors();
    const data = collectData();
    const errors = validate(data);

    // On error we show each invalid field its own message,
    // and scroll to the first invalid field.
    if (Object.keys(errors).length > 0) {
      for (const field in errors) {
        showError(field, errors[field]);
      }
      $("html, body").animate({ scrollTop: $(".invalid").first().offset().top - 100 }, 300);
      return;
    }

    // Send to the server; until the response arrives, the button is disabled.
    $("#submit-button").prop("disabled", true);

    $.ajax({
      url: API_BASE + "/api/register",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify(data),
    })
      .done(function (response) {
        // Instead of a login, we store the team name in the browser.
        localStorage.setItem("teamName", response.name);

        $("#register-form").slideUp();
        $("#success").text(response.message + " Redirecting to the challenges…").removeClass("d-none");
        setTimeout(function () {
          window.location.href = "challenges.html";
        }, 2000);
      })
      .fail(function (xhr) {
        // The server reports errors in the same { errors: { field: message } } form.
        const serverErrors = xhr.responseJSON && xhr.responseJSON.errors;
        if (serverErrors) {
          for (const field in serverErrors) {
            showError(field, serverErrors[field]);
          }
        } else {
          $("#general-error").text("The server is not reachable. Please try again later.").removeClass("d-none");
        }
      })
      .always(function () {
        $("#submit-button").prop("disabled", false);
      });
  });
});
