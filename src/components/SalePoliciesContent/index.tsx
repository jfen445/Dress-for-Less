import React from "react";
import { List, Section, SubSection } from "@/components/PoliciesContent/blocks";

const SalePoliciesContent = () => {
  return (
    <>
      <h1 className="text-3xl font-bold mb-2">
        Dress for Less Sale Terms & Conditions
      </h1>
      <p className="text-sm text-gray-500 mb-6">Last updated: 23/12/2026</p>

      <div className="space-y-3 text-sm leading-relaxed text-gray-700 mb-8">
        <p>
          By placing an order, making payment, collecting a purchased garment or
          accepting delivery of a purchased garment, you confirm that you have
          read, understood and agreed to these Terms & Conditions.
        </p>
        <p>
          These Terms & Conditions apply to the permanent purchase of garments
          from Dress for Less NZ and are separate from our Rental Terms &
          Conditions.
        </p>
        <p>Please read these terms carefully before completing your purchase.</p>
        <p>
          Nothing in these Terms & Conditions limits any rights or remedies you
          may have under the Consumer Guarantees Act 1993, the Fair Trading Act
          1986 or any other applicable New Zealand law.
        </p>
      </div>

      <Section title="1. Definitions">
        <p>In these Terms & Conditions:</p>
        <List
          items={[
            <>
              <strong>
                &ldquo;Dress for Less&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;
                or &ldquo;our&rdquo;
              </strong>{" "}
              means Dress for Less NZ.
            </>,
            <>
              <strong>
                &ldquo;Customer&rdquo;, &ldquo;purchaser&rdquo;, &ldquo;you&rdquo;
                or &ldquo;your&rdquo;
              </strong>{" "}
              means the person who places an order to purchase a garment.
            </>,
            <>
              <strong>&ldquo;Garment&rdquo; or &ldquo;item&rdquo;</strong>{" "}
              includes any dress, outfit, set, accessory or other item available
              for purchase.
            </>,
            <>
              <strong>&ldquo;Purchase&rdquo; or &ldquo;order&rdquo;</strong>{" "}
              means the permanent purchase of an item rather than a temporary
              rental.
            </>,
            <>
              <strong>&ldquo;Working day&rdquo;</strong> means Monday to Friday,
              excluding New Zealand public holidays.
            </>,
          ]}
        />
      </Section>

      <Section title="2. General Sale Terms">
        <p>
          Garments listed in our Sale section are available for permanent
          purchase and are not subject to rental periods, rental return
          deadlines or rental-specific fees.
        </p>
        <p>
          Unless otherwise stated, garments available for purchase are
          pre-loved, ex-rental garments that have previously been worn, cleaned
          and maintained as part of our rental collection.
        </p>
        <p>
          Ownership of the garment transfers to the customer once full payment
          has been received and the garment has been delivered or collected.
        </p>
        <p>
          We may update these Terms & Conditions from time to time. The terms
          that apply to your purchase will generally be the version displayed on
          our website when your order is placed.
        </p>
      </Section>

      <Section title="3. Orders and Payment">
        <SubSection title="3.1 Order confirmation">
          <p>
            An item is not reserved or confirmed until full payment has been
            received and you have received confirmation from Dress for Less.
          </p>
          <p>
            Items are sold on a first-paid, first-confirmed basis. We do not
            guarantee availability and are not required to hold an item while
            waiting for payment.
          </p>
        </SubSection>
        <SubSection title="3.2 Customer information">
          <p>
            You are responsible for ensuring that all information supplied with
            your order is complete and correct, including:
          </p>
          <List
            items={[
              "your full name;",
              "email address;",
              "selected garment and size;",
              "postage selection;",
              "delivery address; and",
              "whether the delivery address is rural.",
            ]}
          />
          <p>
            Please check your order confirmation as soon as it is received and
            contact us promptly if any information is incorrect.
          </p>
        </SubSection>
        <SubSection title="3.3 Prices and additional charges">
          <p>All prices are displayed in New Zealand dollars.</p>
          <p>
            The purchase price covers the permanent purchase of the garment in
            its advertised condition.
          </p>
          <p>
            All ex-rental purchases include free standard postage within New
            Zealand.
          </p>
          <p>
            Additional charges may apply for separately requested delivery
            services or where an order needs to be resent due to incorrect
            delivery information supplied by the customer.
          </p>
        </SubSection>
        <SubSection title="3.4 Coupon codes and store credit">
          <p>
            Coupon codes and rental cancellation store credit cannot be applied
            to garment purchases.
          </p>
        </SubSection>
        <SubSection title="3.5 Item availability">
          <p>
            In rare circumstances, an item may become unavailable due to an
            inventory error, damage or another unforeseen circumstance.
          </p>
          <p>
            Where Dress for Less is unable to fulfil your purchase, we will
            contact you as soon as reasonably possible and issue a full refund
            for the unavailable item.
          </p>
        </SubSection>
      </Section>

      <Section title="4. Garment Information, Condition and Appearance">
        <SubSection title="4.1 Pre-loved and ex-rental condition">
          <p>
            Unless otherwise stated, garments sold by Dress for Less are
            second-hand, ex-rental garments and should not be expected to be in
            brand-new or pristine retail condition.
          </p>
          <p>Reasonable signs of previous wear may include:</p>
          <List
            items={[
              "minor fabric pilling;",
              "loose threads;",
              "fabric pulls;",
              "light fading or discolouration;",
              "small marks or stains;",
              "previous repairs or alterations;",
              "wear around zips, clasps, hems or straps; and",
              "other imperfections consistent with the age and rental history of the garment.",
            ]}
          />
          <p>
            Known significant imperfections, damage and alterations that may
            reasonably affect a customer’s decision to purchase will be
            disclosed in the product description or accompanying photographs
            before purchase.
          </p>
          <p>
            The advertised purchase price may reflect the garment’s age,
            condition, rental history and disclosed imperfections.
          </p>
        </SubSection>
        <SubSection title="4.2 Condition ratings">
          <p>
            Where a condition rating is displayed, it should be interpreted as
            follows:
          </p>
          <List
            items={[
              <>
                <strong>Excellent:</strong> The garment is in near-new condition
                with minimal or no noticeable signs of wear. Minor wear may still
                be present upon close inspection.
              </>,
              <>
                <strong>Great:</strong> The garment has light signs of previous
                wear but remains in very good, presentable condition. Any wear
                should generally be minor or not noticeable when the garment is
                worn.
              </>,
              <>
                <strong>Good:</strong> The garment has some visible signs of
                previous wear, minor imperfections or previous repairs. It
                remains wearable and presentable but should not be expected to
                appear new.
              </>,
              <>
                <strong>Okay:</strong> The garment has more noticeable signs of
                wear or disclosed imperfections. It remains wearable, and
                relevant known flaws will be described or shown on the product
                listing.
              </>,
            ]}
          />
          <p>
            Condition ratings are intended as a general guide and should be read
            alongside the garment-specific description, condition notes and
            photographs.
          </p>
        </SubSection>
        <SubSection title="4.3 Product photographs and colours">
          <p>
            Product photographs may include images supplied by the original
            brand, previous owners, customers or Dress for Less.
          </p>
          <p>
            Original brand and model photographs may be used to demonstrate the
            garment’s design, style and fit and may not represent its current
            condition.
          </p>
          <p>Colours may appear slightly different depending on:</p>
          <List
            items={[
              "lighting;",
              "photography;",
              "editing;",
              "screen settings;",
              "the age of the garment; and",
              "normal colour fading through wear and cleaning.",
            ]}
          />
          <p>
            A minor variation in colour between the garment and an online
            photograph does not automatically entitle the customer to a refund.
          </p>
        </SubSection>
        <SubSection title="4.4 Cleaning and creasing">
          <p>
            Unless otherwise stated, garments are cleaned and prepared before
            being supplied to the customer.
          </p>
          <p>
            Garments sent by post may crease during transit due to being folded
            inside their packaging.
          </p>
          <p>
            Customers should follow the garment’s care instructions when
            steaming, ironing or otherwise preparing the garment for wear.
          </p>
        </SubSection>
      </Section>

      <Section title="5. Sizing, Measurements and Fit">
        <SubSection title="5.1 Label size and recommended size">
          <p>
            The label size shown on a product listing is the size stated on the
            garment’s original brand label.
          </p>
          <p>
            Sizing can differ between brands, styles, fabrics and garment
            designs.
          </p>
          <p>
            Where a recommended size or fit recommendation is provided, it
            represents our general assessment of how the garment may fit based on
            its measurements, fabric stretch, design, previous customer feedback
            and our experience with the garment.
          </p>
          <p>
            A recommended size is a guide only and does not guarantee that the
            garment will fit every person who ordinarily wears that size.
          </p>
        </SubSection>
        <SubSection title="5.2 Measurements">
          <p>
            Garment measurements are approximate and may vary slightly depending
            on:
          </p>
          <List
            items={[
              "where and how the garment is measured;",
              "whether the garment is measured flat or stretched;",
              "fabric movement and construction;",
              "previous alterations or repairs; and",
              "natural changes caused by wear and cleaning.",
            ]}
          />
          <p>
            Measurements are provided to assist with selecting a size and are not
            a guarantee of fit.
          </p>
          <p>
            Please contact us before purchasing if you require a particular
            measurement or further sizing advice.
          </p>
        </SubSection>
        <SubSection title="5.3 Customer responsibility">
          <p>
            Customers are responsible for reviewing the product description,
            label size, recommended fit, condition notes and available
            measurements before completing their purchase.
          </p>
          <p>
            Where available, customers may arrange a try-on appointment before
            purchasing.
          </p>
        </SubSection>
      </Section>

      <Section title="6. Postal Orders">
        <SubSection title="6.1 Postage charges">
          <p>
            All ex-rental purchases include free standard tracked postage
            throughout New Zealand.
          </p>
          <p>
            Unlike rental postage, purchase postage covers delivery to the
            customer only and does not include a prepaid return bag.
          </p>
          <p>
            Additional charges may apply for specially requested delivery
            services, subject to prior agreement.
          </p>
        </SubSection>
        <SubSection title="6.2 Dispatch and delivery">
          <p>
            Postal orders will generally be dispatched within the timeframe
            communicated at checkout or in your order confirmation.
          </p>
          <p>
            Dispatch and delivery timeframes may be affected by weekends, public
            holidays, courier operating days and other circumstances.
          </p>
          <p>
            Estimated courier delivery timeframes are not guaranteed unless
            expressly agreed otherwise.
          </p>
          <p>
            If you require a garment by a particular date, please contact us
            before purchasing.
          </p>
        </SubSection>
        <SubSection title="6.3 Tracking information">
          <p>
            Tracking information will be sent to the email address used for your
            order once the parcel has been prepared or dispatched.
          </p>
          <p>
            Customers are responsible for monitoring tracking information and
            promptly responding to attempted delivery notifications, address
            issues and courier enquiries.
          </p>
        </SubSection>
        <SubSection title="6.4 Delivery addresses">
          <p>You must provide a complete and accurate delivery address.</p>
          <p>
            Dress for Less is not responsible for delays or additional delivery
            costs directly caused by incorrect or incomplete information supplied
            by the customer, subject to applicable New Zealand law.
          </p>
          <p>
            Additional postage charges may apply where a parcel must be
            redirected or resent due to an error made by the customer.
          </p>
        </SubSection>
        <SubSection title="6.5 Postal delays and missing parcels">
          <p>
            If your parcel is significantly delayed, appears lost or has been
            marked as delivered but cannot be located, please contact Dress for
            Less promptly.
          </p>
          <p>
            Customers agree to provide reasonable assistance with any courier
            investigation.
          </p>
          <p>
            Dress for Less will work with the courier provider to investigate the
            issue and provide an appropriate resolution in accordance with
            applicable New Zealand law.
          </p>
        </SubSection>
      </Section>

      <Section title="7. Cancellations, Returns and Exchanges">
        <SubSection title="7.1 Change-of-mind purchases">
          <p>All purchases are final for change-of-mind purposes.</p>
          <p>
            Unless otherwise agreed or required under New Zealand law, refunds,
            exchanges or store credit will not be provided because:
          </p>
          <List
            items={[
              "you have changed your mind;",
              "the garment does not fit;",
              "you selected the wrong garment or size;",
              "the garment does not suit your body shape;",
              "the garment is longer or shorter than expected;",
              "the style does not look as expected;",
              "you no longer require the garment;",
              "your event has been cancelled or postponed;",
              "you have found another outfit; or",
              "your personal circumstances have changed.",
            ]}
          />
          <p>
            Please review all product information carefully before completing
            your purchase.
          </p>
        </SubSection>
        <SubSection title="7.2 Disclosed imperfections">
          <p>
            Refunds, exchanges or store credit will not ordinarily be provided
            solely because of a specific imperfection, repair, alteration or
            other condition issue that was clearly disclosed and brought to your
            attention before purchase.
          </p>
          <p>
            This does not limit your rights in relation to undisclosed faults,
            inaccurate product descriptions or other matters covered by New
            Zealand consumer law.
          </p>
        </SubSection>
        <SubSection title="7.3 Order cancellations and changes">
          <p>
            Once an order has been confirmed, cancellation or change requests are
            not guaranteed.
          </p>
          <p>
            If you have made an error when placing your order, please contact us
            as soon as possible.
          </p>
          <p>
            We may be able to amend your order before it has been dispatched or
            collected, subject to availability and the circumstances of the
            request.
          </p>
          <p>
            Nothing in this section limits your statutory cancellation or refund
            rights.
          </p>
        </SubSection>
      </Section>

      <Section title="8. Faulty, Incorrect or Misdescribed Items">
        <SubSection title="8.1 Checking your garment">
          <p>
            We recommend inspecting your garment as soon as reasonably possible
            after receiving or collecting it.
          </p>
          <p>If your garment has:</p>
          <List
            items={[
              "significant undisclosed damage;",
              "a significant undisclosed stain;",
              "an incorrect size or style compared with your order;",
              "a missing advertised accessory;",
              "a fault inconsistent with its advertised condition; or",
              "another issue that makes it materially different from its product description,",
            ]}
          />
          <p>please contact Dress for Less as soon as reasonably possible.</p>
        </SubSection>
        <SubSection title="8.2 Reporting an issue">
          <p>Your message should include, where available:</p>
          <List
            items={[
              "your name and order number;",
              "a clear description of the issue; and",
              "clear photographs or video showing the issue.",
            ]}
          />
          <p>
            Where reasonably possible, please avoid wearing, washing, altering or
            attempting to repair the garment while the issue is being assessed.
          </p>
        </SubSection>
        <SubSection title="8.3 Assessment and remedies">
          <p>
            Dress for Less may request that the garment be returned for
            inspection.
          </p>
          <p>
            Where an item fails to meet an applicable consumer guarantee, an
            appropriate remedy will be provided in accordance with the Consumer
            Guarantees Act 1993.
          </p>
          <p>Depending on the nature of the issue, this may include:</p>
          <List
            items={[
              "a repair;",
              "a replacement, where available;",
              "a partial refund or compensation; or",
              "a full refund.",
            ]}
          />
          <p>Where required by law, the customer may choose the applicable remedy.</p>
          <p>
            Reasonable return postage costs will be covered by Dress for Less
            where required under New Zealand consumer law.
          </p>
        </SubSection>
      </Section>

      <Section title="9. Ownership and Garment Care">
        <p>
          Following completion of the purchase and delivery or collection of the
          garment, the customer is responsible for its ongoing care, cleaning,
          storage and maintenance.
        </p>
        <p>
          We recommend following the original garment care label and any
          additional care instructions provided.
        </p>
        <p>
          Dress for Less is not responsible for damage caused after delivery or
          collection as a result of:
        </p>
        <List
          items={[
            "incorrect washing or cleaning;",
            "bleaching, soaking or scrubbing;",
            "inappropriate ironing or steaming;",
            "alterations or attempted repairs;",
            "misuse or accidental damage; or",
            "ordinary wear and tear following purchase.",
          ]}
        />
        <p>
          This does not exclude responsibility for faults that existed when the
          garment was supplied or any other obligations under applicable New
          Zealand law.
        </p>
      </Section>

      <Section title="10. Contact Information">
        <p>
          For questions regarding a garment, purchase, delivery or these Terms &
          Conditions, please contact Dress for Less NZ:
        </p>
        <List
          items={[
            <>
              Email:{" "}
              <a href="mailto:dressforlessnz@gmail.com" className="underline">
                dressforlessnz@gmail.com
              </a>
            </>,
            <>
              Instagram:{" "}
              <a
                href="https://www.instagram.com/dressforlessnz"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                @dressforlessnz
              </a>
            </>,
            <>
              Website:{" "}
              <a href="https://www.dressforlessnz.com" className="underline">
                www.dressforlessnz.com
              </a>
            </>,
          ]}
        />
      </Section>
    </>
  );
};

export default SalePoliciesContent;
