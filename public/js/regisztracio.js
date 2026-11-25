// Regisztrációs űrlap: kliensoldali ellenőrzés jQuery-vel, majd küldés az API-nak.

// Az API mezőnevei és a hozzájuk tartozó HTML elemek (id alapján kiválasztva).
// A hibát mindig ezekre az elemekre tesszük ki, akár a kliens, akár a szerver jelzi.
const MEZOK = {
  name: "#csapatnev",
  bio: "#bemutatkozas",
  color: "#csapatszin",
  birthDate: "#szuletesi",
  level: "#szint-csoport",
  categories: "#kategoria-csoport",
  rulesAccepted: "#szabalyzat-csoport",
};

// ---------- Hibák megjelenítése ----------

// Hiba kiírása egy mezőnél: piros keret (CSS osztály) és új hibaüzenet-elem.
function hibaKiir(mezo, uzenet) {
  const $elem = $(MEZOK[mezo]);
  $elem.addClass("hibas");

  // Új HTML elem létrehozása, és beszúrása közvetlenül a mező után
  const $uzenet = $("<div>").addClass("hibauzenet").text(uzenet);
  $elem.after($uzenet);
}

// Egy mező hibájának törlése (pl. amikor a felhasználó javítja).
function hibaTorol(mezo) {
  const $elem = $(MEZOK[mezo]);
  $elem.removeClass("hibas");
  $elem.next(".hibauzenet").remove();
}

// Az összes hiba törlése, osztály alapján kiválasztva.
function osszesHibaTorol() {
  $(".hibas").removeClass("hibas");
  $(".hibauzenet").remove();
  $("#altalanos-hiba").addClass("d-none");
}

// ---------- Ellenőrzés ----------

// Életkor kiszámítása "ÉÉÉÉ-HH-NN" formátumú dátumból (ugyanaz, mint a szerveren).
// Üres vagy nem létező dátumnál null-t ad vissza.
function eletkor(szoveg) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(szoveg)) {
    return null;
  }
  const [ev, honap, nap] = szoveg.split("-").map(Number);
  const szuletes = new Date(ev, honap - 1, nap);
  if (szuletes.getMonth() !== honap - 1 || szuletes.getDate() !== nap) {
    return null;
  }

  const ma = new Date();
  let kor = ma.getFullYear() - ev;
  // Ha idén még nem volt születésnapja, egy évvel fiatalabb.
  const voltSzuletesnap =
    ma.getMonth() > honap - 1 ||
    (ma.getMonth() === honap - 1 && ma.getDate() >= nap);
  if (!voltSzuletesnap) {
    kor--;
  }
  return kor;
}

// Az űrlap adatainak összegyűjtése az API által várt formában.
function adatokOsszegyujtese() {
  return {
    name: $("#csapatnev").val().trim(),
    bio: $("#bemutatkozas").val().trim(),
    color: $("#csapatszin").val(),
    birthDate: $("#szuletesi").val(),
    // A kijelölt radio értéke; ha nincs kijelölve, undefined
    level: $("input[name='szint']:checked").val(),
    // Az összes bepipált kategória értéke tömbként
    categories: $("input[name='kategoria']:checked")
      .map(function () {
        return $(this).val();
      })
      .get(),
    rulesAccepted: $("#szabalyzat").is(":checked"),
  };
}

// Kliensoldali ellenőrzés. Ugyanazok a szabályok, mint a szerveren.
// Visszatérés: { mezőnév: "hibaüzenet" }; ha üres, nincs hiba.
function ellenoriz(adat) {
  const hibak = {};

  // Csak latin betű (az ékezetesek is), hogy hasonmás cirill betűkkel ne lehessen
  // egy létező csapatot utánozni.
  if (!/^[\p{Script=Latin}\d _-]{3,20}$/u.test(adat.name)) {
    hibak.name = "A csapatnév 3–20 karakter: latin betű, szám, szóköz, _ vagy -.";
  }

  if (adat.bio.length < 10 || adat.bio.length > 300) {
    hibak.bio = "A bemutatkozás 10–300 karakter legyen.";
  }

  if (!/^#[0-9a-f]{6}$/i.test(adat.color)) {
    hibak.color = "Válassz csapatszínt.";
  }

  const kor = eletkor(adat.birthDate);
  if (kor === null) {
    hibak.birthDate = "Adj meg egy érvényes dátumot.";
  } else if (kor < 18) {
    hibak.birthDate = "A részvétel 18 éves kortól lehetséges.";
  } else if (kor > 120) {
    hibak.birthDate = "Ellenőrizd a születési dátumot.";
  }

  if (!adat.level) {
    hibak.level = "Válassz tapasztalati szintet.";
  }

  if (adat.categories.length === 0) {
    hibak.categories = "Jelölj meg legalább egy kategóriát.";
  }

  if (!adat.rulesAccepted) {
    hibak.rulesAccepted = "A részvételhez el kell fogadnod a szabályzatot.";
  }

  return hibak;
}

// ---------- Eseménykezelők ----------

// $(function () { ... }): akkor fut le, amikor az oldal HTML-je betöltődött.
$(function () {
  // Meglévő elem módosítása: a dátumválasztóban a legkésőbbi választható nap
  // a mai dátum 18 évvel korábban.
  const hatar = new Date();
  hatar.setFullYear(hatar.getFullYear() - 18);
  const ketJegy = (n) => String(n).padStart(2, "0");
  $("#szuletesi").attr(
    "max",
    `${hatar.getFullYear()}-${ketJegy(hatar.getMonth() + 1)}-${ketJegy(hatar.getDate())}`
  );

  // Ha a felhasználó módosít egy mezőt, annak a hibája eltűnik.
  // Tagnév alapján választjuk ki az összes input és textarea elemet.
  $("input, textarea").on("input change", function () {
    for (const mezo in MEZOK) {
      // closest(): maga az elem vagy a legközelebbi szülő, amely illeszkedik
      if ($(this).closest(MEZOK[mezo]).length > 0) {
        hibaTorol(mezo);
      }
    }
  });

  // Az "Űrlap törlése" gomb a hibákat is törölje.
  $("#regisztracio-urlap").on("reset", osszesHibaTorol);

  // Beküldés
  $("#regisztracio-urlap").on("submit", function (esemeny) {
    esemeny.preventDefault(); // ne töltse újra az oldalt

    osszesHibaTorol();
    const adat = adatokOsszegyujtese();
    const hibak = ellenoriz(adat);

    // Hiba esetén minden hibás mezőhöz kiírjuk a saját üzenetét,
    // és az első hibás mezőhöz görgetünk.
    if (Object.keys(hibak).length > 0) {
      for (const mezo in hibak) {
        hibaKiir(mezo, hibak[mezo]);
      }
      $("html, body").animate({ scrollTop: $(".hibas").first().offset().top - 100 }, 300);
      return;
    }

    // Küldés a szervernek; amíg a válasz meg nem jön, a gomb le van tiltva.
    $("#kuldes-gomb").prop("disabled", true);

    $.ajax({
      url: API_BASE + "/api/register",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify(adat),
    })
      .done(function (valasz) {
        // Bejelentkezés helyett a csapatnevet a böngészőben tároljuk.
        localStorage.setItem("csapatnev", valasz.name);

        $("#regisztracio-urlap").slideUp();
        $("#siker").text(valasz.message + " Átirányítás a feladatokhoz…").removeClass("d-none");
        setTimeout(function () {
          window.location.href = "feladatok.html";
        }, 2000);
      })
      .fail(function (xhr) {
        // A szerver ugyanolyan { errors: { mező: üzenet } } formában jelzi a hibát.
        const szerverHibak = xhr.responseJSON && xhr.responseJSON.errors;
        if (szerverHibak) {
          for (const mezo in szerverHibak) {
            hibaKiir(mezo, szerverHibak[mezo]);
          }
        } else {
          $("#altalanos-hiba").text("A szerver nem érhető el. Próbáld újra később.").removeClass("d-none");
        }
      })
      .always(function () {
        $("#kuldes-gomb").prop("disabled", false);
      });
  });
});
