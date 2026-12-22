using System.Net.Security;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace RiskAnalysis.Infrastructure.ExternalData.Moex;

/// <summary>
/// Проверка сертификата сервера Московской Биржи.
///
/// Сертификат биржи выпущен российским удостоверяющим центром, корневой
/// сертификат которого не входит в состав стандартных образов Linux.
/// Он поставляется вместе с программой и применяется только к узлу биржи:
/// общий список доверенных центров не меняется, проверка имени узла, срока
/// действия и подписи сохраняется.
/// </summary>
public static class MoexCertificateValidator
{
    private const string TrustedHost = "iss.moex.com";
    private const string ServerAuthenticationOid = "1.3.6.1.5.5.7.3.1";
    private const string ResourceName = "russian-trusted-root-ca.pem";

    private static readonly Lazy<X509Certificate2> Root = new(LoadRoot);

    public static bool Validate(
        object sender, X509Certificate? certificate, X509Chain? chain, SslPolicyErrors errors)
    {
        if (errors == SslPolicyErrors.None)
        {
            return true;
        }

        // Исправима только неизвестность корневого центра. Несовпадение имени
        // узла и отсутствие сертификата остаются отказом.
        if (errors != SslPolicyErrors.RemoteCertificateChainErrors ||
            certificate is not X509Certificate2 server ||
            !server.MatchesHostname(TrustedHost))
        {
            return false;
        }

        using var custom = new X509Chain();
        custom.ChainPolicy.TrustMode = X509ChainTrustMode.CustomRootTrust;
        custom.ChainPolicy.CustomTrustStore.Add(Root.Value);
        custom.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
        custom.ChainPolicy.ApplicationPolicy.Add(new Oid(ServerAuthenticationOid));

        // Промежуточные сертификаты передаёт сам сервер.
        if (chain is not null)
        {
            custom.ChainPolicy.ExtraStore.AddRange(chain.ChainPolicy.ExtraStore);
        }

        return custom.Build(server);
    }

    private static X509Certificate2 LoadRoot()
    {
        using var stream = typeof(MoexCertificateValidator).Assembly
            .GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Не найден ресурс {ResourceName}.");
        using var reader = new StreamReader(stream);

        return X509Certificate2.CreateFromPem(reader.ReadToEnd());
    }
}
